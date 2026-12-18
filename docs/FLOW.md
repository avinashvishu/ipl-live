# IPL Live – How the project is built

This document explains the architecture, how data flows through the system, and every HTTP and WebSocket endpoint.
Read it top to bottom once; afterwards the **Endpoint reference** section works as a lookup table.

---

## 1. The big picture

```mermaid
flowchart LR
    subgraph Browser
        UI["Next.js frontend<br/>:3000"]
    end

    UI -- "HTTP /api/*" --> GW
    UI -- "WebSocket /ws/notifications<br/>WebSocket /ws/live" --> GW

    GW["API Gateway<br/>:4000"]
    GW --> AUTH["auth-service<br/>:4001"]
    GW --> TEAM["team-service<br/>:4002"]
    GW --> NOTIFY["notification-service<br/>:4003"]
    GW --> MATCH["match-service<br/>:4004"]

    AUTH --- DB1[("ipl_auth<br/>users")]
    TEAM --- DB2[("ipl_teams<br/>teams")]
    NOTIFY --- DB3[("ipl_notify<br/>subscriptions<br/>notifications<br/>streamstates")]
    MATCH --- DB4[("ipl_matches<br/>matches<br/>simulator_state")]

    DB2 -. "change stream" .-> NOTIFY
    DB4 -. "change stream" .-> MATCH
    NOTIFY -. "GET /api/teams/:id<br/>(validate team)" .-> TEAM
    MATCH -. "GET /api/teams/:short<br/>(team names)" .-> TEAM
```

| Piece | Tech | Responsibility |
|---|---|---|
| **frontend** | Next.js 16 (App Router), React 19, Tailwind CSS 4 | Login / register, user dashboard, admin panel |
| **gateway** | Express 5, http-proxy-middleware | Single entry point. Routes `/api/*` and upgrades `/ws/*` to the right service. Rate-limits login/register. Aggregated health check. |
| **auth-service** | Express 5, bcryptjs, jsonwebtoken | Users, password hashing, JWT issuing, admin user management |
| **team-service** | Express 5, Mongoose | The 10 IPL teams. Public reads, admin-only writes |
| **notification-service** | Express 5, Mongoose, ws | Subscriptions (incl. field-level), watching team changes, storing notifications, pushing them over WebSocket |
| **match-service** | Express 5, Mongoose, ws | Ball-by-ball match simulator, live score WebSocket, admin simulator controls |
| **shared** (`@ipl/shared`) | – | Config, DB connection, JWT middleware, validation/error helpers, `watchCollection()` and WebSocket helpers used by every service |
| **MongoDB 8** | Replica set `rs0` | One database per service. Replica set is required for change streams (a standalone server also works – see §5) |

### Why it is split this way

* **Each service owns its own database** (`ipl_auth`, `ipl_teams`, `ipl_notify`, `ipl_matches`). No service writes another service's data.
* **The notification-service only *reads* the teams collection through a change stream.** The change stream is the event bus: every change, whether it comes from the admin API, a script or `mongosh`, produces exactly one event. This is what makes requirement 7 ("changes made directly in MongoDB must also notify") work without extra code.
* **All services trust the same JWT** (shared `JWT_SECRET`), so the gateway does not need to call auth-service on every request.

---

## 2. Folder structure

```
ipl-score/
├── package.json               # npm workspaces + scripts (dev, start, test:e2e, seed …)
├── .env.example               # all configuration (copy to .env)
├── docker-compose.yml         # MongoDB replica set (+ optional full stack)
├── docs/FLOW.md               # this file
├── scripts/
│   ├── e2e-test.mjs           # automated check of every requirement
│   └── mongosh-update-team.js # example of a direct DB change
├── backend/
│   ├── Dockerfile
│   ├── shared/src/            # @ipl/shared
│   │   ├── config.js  db.js  auth.js  http.js  logger.js
│   │   ├── teamFields.js      # the 9 team fields + labels
│   │   ├── watch.js           # change stream / polling abstraction
│   │   └── ws.js              # WebSocket server with heartbeat
│   └── services/
│       ├── gateway/src/index.js
│       ├── auth-service/src/{index.js, models/User.js, routes/auth.js}
│       ├── team-service/src/{index.js, models/Team.js, routes/teams.js, seed*.js}
│       ├── notification-service/src/
│       │   ├── index.js       # HTTP + WS server + team watcher
│       │   ├── notifier.js    # diff → field filter → store → push
│       │   ├── hub.js         # userId → open sockets
│       │   ├── models/{Subscription, Notification, StreamState}.js
│       │   └── routes/{subscriptions, notifications}.js
│       └── match-service/src/
│           ├── index.js       # HTTP + WS server + matches watcher
│           ├── engine.js      # pure cricket scoring rules
│           ├── simulator.js   # writes one ball at a time to MongoDB
│           ├── scorecard.js   # DB document → WebSocket message
│           └── models/, routes/, squads.js
└── frontend/src/
    ├── app/                   # /, /login, /register, /dashboard, /admin
    ├── components/            # Scorecard, TeamCard, NotificationsPanel, Charts, admin/*
    └── lib/                   # api client, auth context, useSocket, useNotifications, useLiveScore
```

---

## 3. Main flows

### 3.1 Register / log in

```mermaid
sequenceDiagram
    participant U as Browser
    participant G as Gateway
    participant A as auth-service
    participant DB as ipl_auth
    U->>G: POST /api/auth/register {username, password}
    G->>A: proxy
    A->>DB: insert user (bcrypt hash)
    A-->>U: 201 {token, user}
    Note over U: token saved in localStorage
    U->>G: GET /api/auth/me (Authorization: Bearer token)
    G->>A: proxy
    A-->>U: {user}
```

* Tokens are JWTs signed with `JWT_SECRET`, payload `{ sub: userId, username, role }`, valid for `JWT_EXPIRES_IN` (default 7 days).
* An admin account (`ADMIN_USERNAME` / `ADMIN_PASSWORD`, default `admin` / `admin123`) is created on first start. Admins land on `/admin` after login.

### 3.2 Follow a team (optionally only some fields)

```mermaid
sequenceDiagram
    participant U as Browser
    participant N as notification-service
    participant T as team-service
    U->>N: POST /api/subscriptions {teamId}
    N->>T: GET /api/teams/:teamId (does it exist?)
    T-->>N: team
    N-->>U: 201 subscription (fields = [] → "Everything")
    U->>N: PATCH /api/subscriptions/:teamId {fields: ["captain"]}
    N-->>U: subscription (only captain changes will notify)
```

Subscriptions are stored in MongoDB, so they survive restarts.

### 3.3 Admin changes a team → real-time grouped notification

This is the heart of the app (requirements 4, 5, 7, 8 and 10).

```mermaid
sequenceDiagram
    participant Admin as Admin (API, script or mongosh)
    participant T as team-service
    participant DB as ipl_teams.teams
    participant N as notification-service
    participant NDB as ipl_notify
    participant U1 as User A (online, follows everything)
    participant U2 as User B (offline)

    Admin->>T: PATCH /api/teams/RCB {wins: 10, losses: 5, points: 20}
    T->>DB: ONE updateOne({$set: {wins, losses, points}})
    Note over Admin,DB: …or directly: db.teams.updateOne(...) in mongosh
    DB-->>N: change stream event (updatedFields = wins, losses, points)
    N->>N: keep only tracked fields, attach previous values (pre-images)
    N->>NDB: find subscriptions for RCB
    N->>N: per subscriber: filter to the fields they follow
    N->>NDB: insertMany(one grouped notification per subscriber)
    N-->>U1: WS {type: "notification", notification: {title: "3 fields updated", changes: [...]}}
    Note over U2: nothing pushed, but the notification is stored (read = false)
    U2->>N: (later) logs in → GET /api/notifications
    N-->>U2: all stored notifications incl. the one created while offline
```

Key points:

* **One update = one notification.** The admin endpoint writes all changed fields in a single `$set`, so MongoDB emits one change event, so each subscriber gets one notification listing every field. The same holds for a multi-field `updateOne` in mongosh.
* **Field-level filter.** A user following only `captain` gets nothing when `wins` changes. If one update changes `captain` and `wins`, that user's notification lists only `captain`.
* **Nothing is lost on restart.** The change-stream resume token is saved in `ipl_notify.streamstates` after each event, so the service continues where it stopped.
* **Several tabs.** `hub.js` keeps every open socket per user; all tabs get the push, and "mark all read" in one tab is mirrored to the others (`read-all` message).

### 3.4 Read state

* Every notification is created with `read: false`.
* `POST /api/notifications/read-all` marks all of the user's notifications read. `PATCH /api/notifications/:id/read` marks one (clicking an unread item in the UI).

### 3.5 Live match scorecard

```mermaid
sequenceDiagram
    participant S as Simulator (match-service)
    participant DB as ipl_matches.matches
    participant M as match-service watcher
    participant U as Every browser on /ws/live
    loop every SIMULATOR_INTERVAL_MS
        S->>DB: updateOne($set: runs, wickets, batters, bowler, thisOver …)  (one ball)
        DB-->>M: change stream event
        M-->>U: WS {type: "score", match: {...}}
    end
```

* The simulator never talks to sockets itself. It only writes to MongoDB; the change stream broadcasts. So a manual ball from the admin panel, or a `mongosh` edit of the match document, is broadcast the same way.
* Innings break, second innings with a target, and the result are all handled. Thirty seconds after a result, a new match starts with two random teams.
* The admin can start or pause the simulator, change its speed, bowl a specific ball (`•, 1, 2, 3, 4, 6, W, Wd, Nb`) and start a new match with chosen teams.

---

## 4. Data model

### `ipl_auth.users`
| field | type | notes |
|---|---|---|
| username | string | unique, lowercase, 3–30 chars |
| displayName | string | defaults to username |
| passwordHash | string | bcrypt, never returned |
| role | `user` \| `admin` | |
| lastLoginAt, createdAt, updatedAt | date | |

### `ipl_teams.teams` (10 documents)
| field | type |
|---|---|
| name, short, captain, headCoach, homeGround | string |
| titles, wins, losses, points | number |
| color | string (UI only, never notifies) |
| createdAt, updatedAt | date |

### `ipl_notify.subscriptions`
| field | type | notes |
|---|---|---|
| userId, teamId | string | unique together |
| teamShort, teamName | string | kept in sync if the team is renamed |
| fields | string[] | `[]` = everything, otherwise only these fields notify |

### `ipl_notify.notifications`
| field | type | notes |
|---|---|---|
| userId, teamId, teamShort, teamName | string | |
| title | string | `"Captain updated"` or `"3 fields updated"` |
| changes | `[{field, label, value, previous}]` | `previous` present when pre-images are on |
| read | boolean | default `false` |
| readAt, createdAt | date | |

### `ipl_matches.matches`
`status` (`live` / `innings-break` / `completed`), `teamA`, `teamB`, `innings`, `battingTeam`, `bowlingTeam`, `runs`, `wickets`, `legalBalls`, `totalOvers`, `target`, `firstInnings`, `batters[2]`, `bowler`, `bowlers` (figures per bowler), `thisOver[]`, `lastEvent`, `result`.

---

## 5. Change streams vs. polling

`watchCollection()` in `backend/shared/src/watch.js` gives every service one way to "subscribe to a collection":

* **Replica set (recommended, used by docker compose):** MongoDB change streams with `fullDocument: 'updateLookup'` and `fullDocumentBeforeChange: 'whenAvailable'`. team-service enables `changeStreamPreAndPostImages` on `teams` at startup, so notifications include the previous value.
* **Standalone mongod:** the watcher falls back to polling the collection (every 1–1.5 s) and diffing snapshots. Event shape is identical, so grouped and field-level notifications still work, including mongosh edits. The admin "Activity" tab shows which mode is active.

---

## 6. Endpoint reference

Base URL (through the gateway): `http://localhost:4000`
Auth column: **public**, **user** = `Authorization: Bearer <token>` required, **admin** = token of a user with role `admin`.
Errors always look like `{ "error": "message", "details": [{ "path": "field", "message": "…" }] }`.

### 6.1 Gateway

| Method | Path | Auth | Description |
|---|---|---|---|
| GET | `/api/health` | public | Gateway status and the status of each service. `503` if any is down. |

### 6.2 Auth – `auth-service`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| POST | `/api/auth/register` | public | `{ username, password, displayName? }` | `201 { token, user }`. `409` if the username is taken. |
| POST | `/api/auth/login` | public | `{ username, password }` | `{ token, user }`. `401` on wrong credentials. |
| GET | `/api/auth/me` | user | – | `{ user }` |
| GET | `/api/auth/users` | admin | – | `{ users: User[] }` |
| PATCH | `/api/auth/users/:id/role` | admin | `{ role: "user" \| "admin" }` | `{ user }` (cannot change your own role) |
| DELETE | `/api/auth/users/:id` | admin | – | `204` |

`User = { id, username, displayName, role, createdAt, lastLoginAt }`. Login and register are rate-limited to 50 requests per 15 minutes per IP.

```bash
curl -X POST localhost:4000/api/auth/register -H 'Content-Type: application/json' \
  -d '{"username":"rahul","password":"secret123"}'
# {"token":"eyJhbGciOi…","user":{"id":"…","username":"rahul","displayName":"rahul","role":"user",…}}
```

### 6.3 Teams – `team-service`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| GET | `/api/teams` | public | – | `{ teams: Team[], fields: TeamField[] }`, sorted by points |
| GET | `/api/teams/fields` | public | – | `{ fields: [{ key, label, type }] }` |
| GET | `/api/teams/:idOrShort` | public | – | `{ team }`. Accepts the Mongo id or the short code (`RCB`). |
| PATCH | `/api/teams/:idOrShort` | admin | any subset of `name, short, captain, headCoach, homeGround, titles, wins, losses, points, color` | `{ team, changedFields }`. Only changed fields are written, in one update, so **one grouped notification**. |
| POST | `/api/teams/:idOrShort/result` | admin | `{ result: "win" \| "loss" \| "no-result" }` | `{ team, changedFields }`. Win adds 1 to wins and 2 to points; loss adds 1 to losses; no-result adds 1 to points. |
| POST | `/api/teams/admin/reset` | admin | – | `{ changedTeams, teams }`. Restores seed values and keeps ids, so subscriptions survive. |

`Team = { id, name, short, captain, headCoach, homeGround, titles, wins, losses, points, color, createdAt, updatedAt }`

```bash
curl -X PATCH localhost:4000/api/teams/GT -H "Authorization: Bearer $ADMIN" \
  -H 'Content-Type: application/json' -d '{"wins":10,"losses":5,"points":20}'
# {"team":{…},"changedFields":["wins","losses","points"]}  -> followers get "3 fields updated"
```

### 6.4 Subscriptions – `notification-service`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| GET | `/api/subscriptions` | user | – | `{ subscriptions: Subscription[] }` |
| POST | `/api/subscriptions` | user | `{ teamId, fields?: TeamFieldKey[] }` | `201 { subscription }`. Following again updates the fields. |
| PATCH | `/api/subscriptions/:teamId` | user | `{ fields: TeamFieldKey[] }` (`[]` = everything) | `{ subscription }` |
| DELETE | `/api/subscriptions/:teamId` | user | – | `204` |

`Subscription = { id, teamId, teamShort, teamName, fields, everything, notificationCount, unreadCount, createdAt }`

### 6.5 Notifications – `notification-service`

| Method | Path | Auth | Query / body | Response |
|---|---|---|---|---|
| GET | `/api/notifications` | user | `?status=all\|unread&limit=1..200&before=<ISO date>&teamId=` | `{ notifications, unreadCount, total }`, newest first. Includes notifications created while the user was offline. |
| GET | `/api/notifications/unread-count` | user | – | `{ unreadCount }` |
| POST | `/api/notifications/read-all` | user | – | `{ updated, unreadCount: 0 }` |
| PATCH | `/api/notifications/:id/read` | user | – | `{ notification, unreadCount }` |
| GET | `/api/notifications/admin/stats` | admin | – | `{ notifications: {total, unread}, subscriptions: {total, byTeam[]}, realtime: {onlineUsers, connections, watcherMode} }` |
| GET | `/api/notifications/admin/recent` | admin | – | `{ notifications }` (last 50 across all users) |

`Notification = { id, teamId, teamShort, teamName, title, changes: [{ field, label, value, previous? }], read, createdAt }`

```json
{
  "id": "6763…",
  "teamShort": "GT",
  "teamName": "Gujarat Titans",
  "title": "3 fields updated",
  "changes": [
    { "field": "wins",   "label": "Wins",   "value": 10, "previous": 9 },
    { "field": "losses", "label": "Losses", "value": 5,  "previous": 4 },
    { "field": "points", "label": "Points", "value": 20, "previous": 18 }
  ],
  "read": false,
  "createdAt": "2026-12-18T12:55:15.215Z"
}
```

### 6.6 Matches – `match-service`

| Method | Path | Auth | Body | Response |
|---|---|---|---|---|
| GET | `/api/matches/live` | public | – | `{ match: Scorecard \| null }`, same shape as the WebSocket message |
| GET | `/api/matches` | public | – | `{ matches: Scorecard[] }` (last 10) |
| GET | `/api/matches/simulator` | admin | – | `{ simulator: { running, intervalMs, outcomes }, teams }` |
| POST | `/api/matches/simulator/start` | admin | – | `{ simulator }` |
| POST | `/api/matches/simulator/pause` | admin | – | `{ simulator }` |
| PATCH | `/api/matches/simulator` | admin | `{ intervalMs: 500..60000 }` | `{ simulator }` |
| POST | `/api/matches/new` | admin | `{ teamA?, teamB?, totalOvers? }` (both teams or neither) | `201 { match }` |
| POST | `/api/matches/live/ball` | admin | `{ outcome?: "•" \| "1" \| "2" \| "3" \| "4" \| "6" \| "W" \| "Wd" \| "Nb" }` | `{ match }`. Random ball when omitted. |

Each service also answers `GET /health` on its own port.

---

## 7. WebSocket reference

Both sockets go through the gateway, which proxies the upgrade to the owning service. The server pings every 30 s and drops dead connections. The frontend reconnects with backoff (1 s, 2 s, 4 s … up to 15 s).

### 7.1 `ws://localhost:4000/ws/notifications?token=<JWT>` (user)

An invalid token is closed with code `4401`.

| Direction | Message | When |
|---|---|---|
| server → client | `{ "type": "hello", "user": {id, username}, "unreadCount": 3, "watcherMode": "change-stream" }` | right after connecting |
| server → client | `{ "type": "notification", "notification": Notification }` | a followed team changed |
| server → client | `{ "type": "read-all" }` | the user marked all read (any tab) |
| server → client | `{ "type": "read", "id": "…", "unreadCount": 2 }` | one notification marked read |
| client → server | `{ "type": "ping" }` → `{ "type": "pong" }` | optional keep-alive |

### 7.2 `ws://localhost:4000/ws/live` (public)

The current match is sent on connect, then again after every ball.

```json
{
  "type": "score",
  "match": {
    "id": "…",
    "status": "live",
    "title": "Royal Challengers Bengaluru v Chennai Super Kings",
    "innings": 1,
    "battingTeam": { "short": "RCB", "name": "Royal Challengers Bengaluru" },
    "bowlingTeam": { "short": "CSK", "name": "Chennai Super Kings" },
    "runs": 117,
    "wickets": 3,
    "overs": "12.5",
    "totalOvers": 20,
    "runRate": 9.12,
    "target": null,
    "runsNeeded": null,
    "ballsLeft": 43,
    "requiredRunRate": null,
    "firstInnings": null,
    "batters": [
      { "name": "Liam Livingstone", "runs": 26, "balls": 18, "fours": 2, "sixes": 1, "strikeRate": 144.4, "onStrike": true },
      { "name": "Jitesh Sharma", "runs": 9, "balls": 3, "fours": 1, "sixes": 0, "strikeRate": 300, "onStrike": false }
    ],
    "bowler": { "name": "Khaleel Ahmed", "overs": "3.5", "runs": 44, "wickets": 2, "economy": 11.5 },
    "thisOver": ["3", "W", "2", "6", "Wd", "1"],
    "thisOverRuns": 13,
    "overNumber": 13,
    "lastEvent": "1 run to Jitesh Sharma",
    "result": ""
  }
}
```

---

## 8. Requirement checklist

| # | Requirement | Where it is implemented |
|---|---|---|
| 1 | Register / log in with tokens | auth-service `routes/auth.js`, JWT in `shared/auth.js` |
| 2 | 10 teams with all fields | team-service `models/Team.js`, `seedData.js` |
| 3 | Subscribe / unsubscribe, persisted | notification-service `routes/subscriptions.js` |
| 4 | Real-time push without refresh | `/ws/notifications`, `hub.js`, `notifier.js` |
| 5 | Stored notifications, returned at next login | `Notification` model + `GET /api/notifications` |
| 6 | Unread by default, mark all read | `read` flag + `POST /api/notifications/read-all` |
| 7 | Admin endpoint + direct DB changes notify | `PATCH /api/teams/:id` + change stream in `shared/watch.js` |
| 8 | Multi-field update → one grouped notification | single `$set` → one change event → one notification |
| 9 | Live score WebSocket with every listed field | match-service `/ws/live`, `scorecard.js`, `simulator.js` |
| 10 | Field-level subscriptions | `fields` on subscription + filter in `notifier.js` |

Run `npm run test:e2e` with the backend running to check all of these automatically.
