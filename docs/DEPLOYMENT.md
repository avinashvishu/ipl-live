# Deploying IPL Live

This guide takes the app from your laptop to the internet. It covers the frontend, the five backend services, the database and HTTPS, with three ways to host them. Pick one path and follow its steps in order.

> **Two rules that drive every choice below**
>
> 1. **The backend must run as an always-on Node.js server.** It holds WebSocket connections open and watches MongoDB change streams, so serverless functions (Vercel/Netlify functions, AWS Lambda) **will not work for the backend**. The frontend can go anywhere.
> 2. **MongoDB must be a replica set** for change streams. MongoDB Atlas always is, even on the free tier. A standalone server still works, but the services fall back to polling every 1–1.5 s.

---

## 1. What gets deployed

```mermaid
flowchart LR
    B["Browser"] -- "HTTPS  https://app…" --> FE["Frontend<br/>Next.js<br/>(Vercel)"]
    B -- "HTTPS /api/*<br/>WSS /ws/*" --> API
    subgraph API["Backend – one Docker container (Render)"]
        GW["gateway :$PORT"] --> S1["auth :4001"]
        GW --> S2["team :4002"]
        GW --> S3["notification :4003"]
        GW --> S4["match :4004"]
    end
    API -- "mongodb+srv:// (TLS)" --> DB[("MongoDB Atlas<br/>replica set")]
```

| Piece | What it is | Where it can run |
|---|---|---|
| Frontend | Next.js 16 app in `frontend/` | Vercel (easiest), Netlify, Render, or a Docker container |
| Backend | 5 Express services in `backend/`, built from **one** image (`backend/Dockerfile`) | Render, Railway, Fly.io, a VPS, Kubernetes. Anything that runs a long-lived container |
| Database | MongoDB 8 replica set | MongoDB Atlas (managed), or the `mongo` container on your own server |
| HTTPS | TLS certificates | Automatic on Vercel/Render/Railway. Caddy does it on a VPS |

**One container or five?** By default the backend image runs **all five services in one container** (`npm start`). Only the gateway is public, and it listens on `$PORT`. The other services talk over `localhost`. That's the cheapest option and plenty for this app. You can still split them into five containers later (path D) without code changes.

---

## 2. Choose a path

| Path | Hosting | Monthly cost (approx.) | Effort | Best for |
|---|---|---|---|---|
| **A. Managed (recommended)** | Atlas + Render + Vercel | Free to try. About one small paid instance for always-on | Low, all in browser dashboards | Most people, demos, portfolios |
| **B. Railway** | Atlas + Railway (+ Vercel) | Hobby plan, usage-based | Low | If you prefer Railway |
| **C. Your own server** | One VPS running Docker Compose + Caddy | Price of one VPS | Medium, needs SSH and DNS | Full control, everything in one place |
| **D. Separate services** | Each service as its own container | Highest | Higher | Learning microservices ops, scaling teams |

Prices change, so check each provider's pricing page before you commit. Facts in this guide that depend on providers were checked in December 2026:

* **MongoDB Atlas free cluster:** 3-node replica set, MongoDB 8.0, 0.5 GB storage, 500 connections, 100 operations/second. Change streams are supported. Atlas pauses a free cluster after 30 days with zero connections. ([Atlas free cluster limits](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/))
* **Render free web services:** spin down after 15 minutes with no inbound traffic and take about a minute to wake. Messages on open WebSockets count as traffic. You get 750 free instance hours per month. ([Render free tier](https://render.com/docs/free))
* **Railway:** new accounts get a one-time $5 trial credit. The Hobby plan is $5/month and includes $5 of usage. ([Railway plans](https://docs.railway.com/pricing/plans))

---

## 3. Before you start (all paths)

1. **Put the code on GitHub.** The project is already a git repository. Create an **empty private** repository on GitHub, then:
   ```bash
   cd ipl-score
   git remote add origin https://github.com/<you>/ipl-live.git
   git push -u origin main
   ```
2. **Generate a JWT secret.** In production the services **refuse to start** without a secret of at least 32 random characters.
   ```bash
   openssl rand -hex 32
   ```
3. **Pick a strong admin password.** The admin account is created on first start from `ADMIN_USERNAME` / `ADMIN_PASSWORD`. Changing these variables later doesn't change an account that already exists.

---

## Path A – MongoDB Atlas + Render + Vercel (recommended)

### A1. Create the database (MongoDB Atlas)

1. Sign up at [mongodb.com/atlas](https://www.mongodb.com/atlas) and create a project.
2. **Create a cluster.** Choose the **Free** tier and the region closest to where Render will run (for example AWS Frankfurt or AWS N. Virginia).
3. **Database Access → Add New Database User.** Use password authentication with a long generated password. Role: **Atlas admin**.
   * With the narrower **Read and write to any database** role everything still works. The team-service just can't enable "pre-images", so notifications won't show the previous value of a field.
4. **Network Access → Add IP Address → `0.0.0.0/0`** (allow from anywhere). Render and Vercel don't have fixed outgoing IPs on the basic plans. The database is still protected by the user/password and TLS. If you later use a host with static egress IPs, replace this with those IPs.
5. **Connect → Drivers → Node.js** and copy the connection string. It looks like this:
   ```
   mongodb+srv://ipl_app:<password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority&appName=ipl-live
   ```
   Put your password in place of `<password>`. Don't add a database name: each service picks its own (`ipl_auth`, `ipl_teams`, `ipl_notify`, `ipl_matches`).

### A2. Deploy the backend (Render)

**Option 1 – Blueprint (fastest).** The repository includes `render.yaml`.

1. Sign up at [render.com](https://render.com) with your GitHub account.
2. **New → Blueprint** and select your repository. Render reads `render.yaml` and proposes one web service, `ipl-live-api`.
3. Fill in the values it asks for:
   | Key | Value |
   |---|---|
   | `MONGO_URI` | the Atlas connection string from A1 |
   | `CORS_ORIGIN` | `https://placeholder.vercel.app` for now. You'll fix it in A4 |
   | `ADMIN_PASSWORD` | your strong admin password |
   `JWT_SECRET` is generated for you.
4. Choose a plan. **Starter** stays awake. **Free** works for trying it out, but it sleeps after 15 minutes without traffic, which interrupts the live feed.
5. Click **Apply** and wait for the first deploy. The build takes about 2–3 minutes.

**Option 2 – Manual.** New → Web Service → your repository, then:
* Language/Runtime: **Docker**
* Dockerfile path: `./backend/Dockerfile`. Docker build context: `.` (repository root)
* Health check path: `/api/health`
* Environment variables: `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET` (your 64-character hex string), `CORS_ORIGIN`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`

**Check it.** Your API URL looks like `https://ipl-live-api.onrender.com`. Open:
```
https://ipl-live-api.onrender.com/api/health
```
You should see `"gateway":"ok"` and four services with `"status":"ok"`. In the Render **Logs** tab, look for `change stream open on ipl_teams.teams`. That confirms real-time mode is active rather than polling.

> Render sets `PORT` automatically and the gateway listens on it. You don't need to set `GATEWAY_PORT`.

### A3. Deploy the frontend (Vercel)

1. Sign up at [vercel.com](https://vercel.com) with GitHub. Click **Add New → Project** and import the repository.
2. **Root Directory: `frontend`** (important, because the repository root is the backend). Vercel detects Next.js automatically.
3. **Environment Variables:**
   | Key | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | `https://ipl-live-api.onrender.com` (your Render URL, no trailing slash) |
4. Click **Deploy**. You'll get a URL like `https://ipl-live.vercel.app`.

`NEXT_PUBLIC_API_URL` is baked into the browser bundle at **build time**. If you change it, redeploy the frontend. The WebSocket URL is derived from it automatically (`https://…` becomes `wss://…`).

### A4. Connect the two (CORS)

The API only accepts browser requests from origins listed in `CORS_ORIGIN`.

1. In Render, open `ipl-live-api` → **Environment**.
2. Set `CORS_ORIGIN` to your exact Vercel URL, for example `https://ipl-live.vercel.app`. To allow several origins (a custom domain, a preview URL), separate them with commas and no spaces.
3. Save. Render redeploys automatically.

### A5. Smoke test

1. Open your Vercel URL, register a user, and follow two teams.
2. In a private window, log in as `admin` with your production password. Go to **Admin panel → Teams**, change two fields of a followed team, and save. The user window should show **one** grouped notification within a second.
3. The header shows **Stream live** and the scorecard shows **Feed live**, so both WebSockets are connected.
4. Optional: run the automated checks against production **before you have real users**. They create a test user and reset the teams to defaults.
   ```bash
   API_URL=https://ipl-live-api.onrender.com \
   MONGO_URI='mongodb+srv://…' \
   ADMIN_PASSWORD='your-admin-password' \
   npm run test:e2e
   ```

### A6. Custom domains (optional)

* **Vercel:** Project → Settings → Domains → add `app.yourdomain.com` and create the DNS record it shows.
* **Render:** Service → Settings → Custom Domains → add `api.yourdomain.com` and create the CNAME it shows.
* Then update `NEXT_PUBLIC_API_URL` on Vercel and redeploy, and update `CORS_ORIGIN` on Render.

Certificates are issued automatically on both.

---

## Path B – Railway (instead of Render)

Use Atlas (A1) for the database and Vercel (A3) for the frontend, as in path A. Only the backend host changes.

1. [railway.com](https://railway.com) → **New Project → Deploy from GitHub repo** and select the repository.
2. In the service's **Variables**, add:
   * `RAILWAY_DOCKERFILE_PATH=/backend/Dockerfile` (tells Railway which Dockerfile to build)
   * `NODE_ENV=production`, `MONGO_URI`, `JWT_SECRET`, `CORS_ORIGIN`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`
3. **Settings → Networking → Generate Domain.** Railway gives you `https://<name>.up.railway.app` and injects `PORT`.
4. **Settings → Deploy → Healthcheck Path:** `/api/health`.
5. Use the Railway URL as `NEXT_PUBLIC_API_URL` on Vercel, then follow A4 and A5.

Railway can also host MongoDB, but Atlas is recommended: it's a real replica set with backups, which change streams need.

---

## Path C – Your own server (VPS) with Docker Compose + Caddy

Everything, including MongoDB, runs on one Linux server. Caddy terminates HTTPS with automatic Let's Encrypt certificates and proxies WebSockets.

**You need:** a VPS with at least 2 GB of RAM (Ubuntu 24.04 is fine), a domain name, and SSH access.

1. **DNS.** Create two **A records** pointing to the server's IP address:
   * `app.yourdomain.com` for the frontend
   * `api.yourdomain.com` for the API and WebSockets
2. **Install Docker** on the server by following [docs.docker.com/engine/install/ubuntu](https://docs.docker.com/engine/install/ubuntu/). Then open the firewall for web traffic only:
   ```bash
   sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
   ```
3. **Get the code:**
   ```bash
   git clone https://github.com/<you>/ipl-live.git && cd ipl-live
   ```
4. **Create `.env`** in the repository root:
   ```bash
   APP_DOMAIN=app.yourdomain.com
   API_DOMAIN=api.yourdomain.com
   CORS_ORIGIN=https://app.yourdomain.com
   TRUST_PROXY=1
   JWT_SECRET=<output of: openssl rand -hex 32>
   ADMIN_USERNAME=admin
   ADMIN_PASSWORD=<strong password>
   ```
5. **Start everything:**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```
   This starts MongoDB (a replica set, initialised automatically), the five services as separate containers, the frontend, and Caddy. Only ports 80 and 443 are exposed. MongoDB isn't reachable from the internet.
6. **Check it:** open `https://api.yourdomain.com/api/health`, then `https://app.yourdomain.com`.
7. **Update after new commits:**
   ```bash
   git pull && docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```
8. **Back up the database.** For example, a nightly cron job:
   ```bash
   docker compose exec -T mongo mongodump --archive --gzip > backup-$(date +%F).gz
   ```
   Copy the file off the server (to S3, Backblaze or similar).

Files used: `docker-compose.yml`, `docker-compose.prod.yml`, `deploy/Caddyfile`, `backend/Dockerfile`, `frontend/Dockerfile`.

---

## Path D – Each microservice separately (advanced)

The same image runs any single service when you override its start command. `docker-compose.yml` already does this, and it maps directly to Kubernetes, ECS, Fly.io apps or Render private services.

| Service | Start command | Public? | Needs |
|---|---|---|---|
| gateway | `npm start -w @ipl/gateway` | **yes** (`PORT` or `GATEWAY_PORT`) | `AUTH_SERVICE_URL`, `TEAM_SERVICE_URL`, `NOTIFY_SERVICE_URL`, `MATCH_SERVICE_URL` |
| auth-service | `npm start -w @ipl/auth-service` | no (4001) | `MONGO_URI`, `JWT_SECRET`, `ADMIN_*` |
| team-service | `npm start -w @ipl/team-service` | no (4002) | `MONGO_URI`, `JWT_SECRET` |
| notification-service | `npm start -w @ipl/notification-service` | no (4003) | `MONGO_URI`, `JWT_SECRET`, `TEAM_SERVICE_URL` |
| match-service | `npm start -w @ipl/match-service` | no (4004) | `MONGO_URI`, `JWT_SECRET`, `TEAM_SERVICE_URL` |

Every service needs the **same** `JWT_SECRET` and `CORS_ORIGIN`, and `NODE_ENV=production`.

**Scaling limits, so you don't create duplicates:**

* Run **exactly one** instance of `notification-service` and of `match-service`. Each instance opens its own change stream, so two notification instances would store every notification twice. Two match instances would both run the simulator.
* `gateway`, `auth-service` and `team-service` are stateless and can run as many replicas as you like.
* To scale notifications horizontally later, add Redis (or another message bus): one instance consumes the change stream and publishes, and every instance pushes to its own sockets. The gateway's load balancer must support WebSockets (sticky sessions aren't required).

---

## 4. Environment variable reference

| Variable | Used by | Default | Production value |
|---|---|---|---|
| `NODE_ENV` | all | – | `production` (the Docker image sets it) |
| `MONGO_URI` | all with DB | `mongodb://localhost:27017/?replicaSet=rs0&directConnection=true` | Atlas `mongodb+srv://…`, or `mongodb://mongo:27017/?replicaSet=rs0&directConnection=true` on a VPS |
| `JWT_SECRET` | all | dev value | **required**, 32+ random characters |
| `JWT_EXPIRES_IN` | auth | `7d` | as you like |
| `CORS_ORIGIN` | all | `http://localhost:3000` | your frontend URL(s), comma-separated |
| `TRUST_PROXY` | all | `1` in production, `0` otherwise | `1` behind Render, Railway or Caddy |
| `PORT` / `GATEWAY_PORT` | gateway | `4000` | set by the platform |
| `AUTH_PORT`, `TEAM_PORT`, `NOTIFY_PORT`, `MATCH_PORT` | services | `4001`–`4004` | keep |
| `AUTH_SERVICE_URL` … `MATCH_SERVICE_URL` | gateway, notify, match | `http://localhost:400x` | keep for one container; service hostnames for path D |
| `AUTH_DB`, `TEAMS_DB`, `NOTIFY_DB`, `MATCH_DB` | services | `ipl_auth`, `ipl_teams`, `ipl_notify`, `ipl_matches` | keep |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | auth | `admin` / `admin123` | **change the password** |
| `SIMULATOR_AUTOSTART` | match | `true` | `false` to start paused |
| `SIMULATOR_INTERVAL_MS` | match | `4000` | 4000 is about 21,600 small writes a day, well within the Atlas free tier |
| `NEXT_PUBLIC_API_URL` | frontend (build time) | `http://localhost:4000` | public API URL, e.g. `https://api.yourdomain.com` |

---

## 5. Go-live checklist

- [ ] `JWT_SECRET` is a fresh random value, not the one from `.env.example`
- [ ] `ADMIN_PASSWORD` is strong, and you've logged in once to confirm it
- [ ] `CORS_ORIGIN` exactly matches the frontend URL (scheme included, no trailing slash)
- [ ] `/api/health` returns 200, and the logs say `change stream open` (not `polling`)
- [ ] Admin panel → Activity shows **Watcher: Stream** and **Services up 4/4**
- [ ] The database isn't publicly reachable without credentials (Atlas user/password, or no exposed port on a VPS)
- [ ] Backups are on (Atlas backups on a paid tier, or the `mongodump` cron job on a VPS)
- [ ] Uptime monitoring pings `/api/health` (UptimeRobot, Better Stack, or similar)
- [ ] The backend plan doesn't sleep, if you need the live feed always on

---

## 6. Troubleshooting

| Symptom | Cause and fix |
|---|---|
| Service log says `FATAL: set JWT_SECRET…` | `NODE_ENV=production` without a strong secret. Set `JWT_SECRET` to 32+ random characters. |
| Browser console: *blocked by CORS policy* | `CORS_ORIGIN` on the backend doesn't match the page's origin exactly. Fix it and redeploy the backend. |
| Login works but the header says **Offline** / **Connecting…** | The WebSocket can't connect. Check that `NEXT_PUBLIC_API_URL` uses `https://` (it becomes `wss://`) and that the frontend was redeployed after changing it. Make sure your host supports WebSockets. All hosts in this guide do; serverless functions don't. |
| Log says `change streams unavailable – polling …` | MongoDB isn't a replica set. Use Atlas, or start `mongod` with `--replSet rs0` and run `rs.initiate()`. The app still works, just with up to about 1.5 s delay. |
| `MongoServerSelectionError` on startup | Atlas Network Access doesn't include the server's IP (add `0.0.0.0/0` or the host's egress IPs), or the password in `MONGO_URI` has special characters that aren't URL-encoded. |
| Notifications have no "previous" value | The database user can't run `collMod`. Give it the Atlas admin role. This is optional. |
| First request after a while takes about a minute | Render free instance waking up. Upgrade to an always-on plan. |
| `/api/health` returns 503 | One of the internal services crashed. Check the logs for the service named in the response. In single-container mode the container restarts automatically. |
| Duplicate notifications | More than one `notification-service` instance is running. Scale it to exactly 1 (see path D). |
