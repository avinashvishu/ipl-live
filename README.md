# IPL Live

Follow IPL teams and get real-time updates, with a live match scorecard.

- `frontend/`: Next.js app (deployed on Vercel, root directory `frontend`)
- `backend/`: Express services (deployed on Render from `render.yaml`)
- Database: MongoDB Atlas

## Run locally

```bash
npm run install:all
cp .env.example .env
docker compose up -d mongo
npm run dev            # backend on :4000
npm run dev:frontend   # frontend on :3000
```
