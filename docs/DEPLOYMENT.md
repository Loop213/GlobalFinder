# Production Deployment Guide

## 1. Frontend (Vercel)
1. Import this repository in Vercel and set **Root Directory** to `apps/web`.
2. Set Build Command: `cd ../.. && npm run build -w packages/shared && npm run build -w apps/web`.
3. Configure Environment Variable:
   - `NEXT_PUBLIC_API_URL=https://api.yourdomain.com/api/v1`

## 2. Backend API & BullMQ Workers (Render / Railway / Fly.io / ECS)
1. Provision **MongoDB Atlas** cluster and **Managed Redis** instance.
2. Deploy **API Service** using `apps/api/Dockerfile` (`node apps/api/dist/server.js`).
3. Deploy **Background Worker Service** using the same image with start command `node apps/api/dist/worker.js` and `ALLOW_IN_MEMORY_QUEUE=false`.
4. Required production environment variables:
   - `NODE_ENV=production`
   - `MONGODB_URI` (MongoDB Atlas connection string)
   - `REDIS_URL`
   - `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (64-char random hex)
   - `ENCRYPTION_KEY` (exact 64 hex chars / 32 bytes for AES-256-GCM)
   - `UNSUBSCRIBE_SECRET`
   - `FRONTEND_URL` & `CORS_ORIGINS` (your Vercel domain)
   - `API_PUBLIC_URL` (your API domain for OAuth callbacks & unsubscribe links)

## 3. Docker Compose (Self-Hosted Full Stack)
```bash
cp .env.example apps/api/.env
docker compose up --build -d
```
