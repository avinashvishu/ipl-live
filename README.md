# IPL Live – Team Updates & Live Scorecard

Register, follow your IPL teams (or only the fields you care about) and get notified **in real time** when an admin changes them, through the API, a script or straight in `mongosh`. Notifications that arrive while you are away are waiting for you at your next login. The dashboard also has a ball-by-ball live scorecard over WebSocket.

* **Frontend:** Next.js 16 (App Router) · React 19 · Tailwind CSS 4
* **Backend:** Express 5 microservices (gateway, auth, team, notification, match) · Mongoose · `ws`
* **Database:** MongoDB 8 replica set (change streams)

See **[docs/FLOW.md](docs/FLOW.md)** for the architecture, flow diagrams and the full endpoint reference, and **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)** to put it online (MongoDB Atlas + Render + Vercel, Railway, or your own server).

## Quick start (local development)

Requirements: Node.js 20.9 or newer, and Docker (for MongoDB) or a local MongoDB.

```bash
# 1. Install everything (backend workspaces + frontend)
npm run install:all

# 2. Configuration (the defaults work out of the box)
cp .env.example .env
cp frontend/.env.example frontend/.env.local

# 3. Start MongoDB as a single-node replica set
docker compose up -d mongo

# 4. Start the 5 backend services (gateway on :4000)
npm run dev

# 5. In a second terminal, start the frontend (:3000)
npm run dev:frontend
```

Open http://localhost:3000.

* **Admin login:** `admin` / `admin123` (change `ADMIN_USERNAME` / `ADMIN_PASSWORD` in `.env` before the first start). Admins land on the **Admin panel**.
* **User:** use **Register** to create an account and follow teams.

### Without Docker

Run MongoDB yourself as a replica set:

```bash
mongod --replSet rs0 --dbpath ./data
mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'
```

A plain standalone `mongod` also works: set `MONGO_URI=mongodb://localhost:27017/` and the services fall back to polling instead of change streams.

### Everything in Docker

```bash
# needs JWT_SECRET (32+ random chars) in .env, because the containers run in production mode
docker compose up --build
```

## Try the real-time flow

1. Log in as a user in one browser window and follow **RCB**. In **CSK**'s "Notify me about" row, select only **Captain**.
2. Log in as `admin` in another window (or a private window). In **Admin panel → Teams**, pick RCB, change wins, losses and points, and save. The user sees **one** "3 fields updated" notification instantly, with a toast.
3. Change CSK's **wins**: the user gets nothing, because they follow only the captain. Change CSK's **captain**: the user is notified.
4. Log the user out, change a team, then log back in. The notification is there, unread.
5. Change a team straight in MongoDB:
   ```bash
   docker compose exec -T mongo mongosh ipl_teams < scripts/mongosh-update-team.js
   ```
6. **Admin panel → Live match**: pause or resume the simulator, change its speed, bowl specific balls, or start a new match.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | All backend services with auto-reload |
| `npm start` | All backend services (no reload) |
| `npm run dev:frontend` | Next.js dev server |
| `npm run test:e2e` | Automated end-to-end check of every requirement (backend must be running) |
| `npm run seed -- --reset` | Reset the 10 teams to their default values |
| `docker compose up -d mongo` | MongoDB replica set only |

## Ports

| Service | Port |
|---|---|
| Frontend | 3000 |
| API gateway (HTTP + WebSocket) | 4000 |
| auth / team / notification / match services | 4001 / 4002 / 4003 / 4004 |
| MongoDB | 27017 |
