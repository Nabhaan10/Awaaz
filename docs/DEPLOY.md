# Deploying PolyDesk

PolyDesk is two pieces:

| Piece | What it is | Where it runs |
|---|---|---|
| **Frontend** (`frontend/`) | Static website (Vite build) | **Vercel** |
| **API** (`backend/`) | FastAPI container; complaints, users and vectors live in files under `/data` | **Railway** (service with a persistent **Volume** mounted at `/data`) |

Why not all on Vercel: the API keeps its data in files. A serverless function has no durable disk, so accounts and
complaints would vanish between requests.

## Rules the API service must follow

1. **Exactly one replica** (`backend/railway.json` sets `numReplicas: 1`; do not scale it). Data is file-based with an
   in-process lock and rate limits are in memory; two replicas would corrupt data and split the limits.
2. **A Volume mounted at `/data`.** Without it, every redeploy wipes all users and complaints.
3. **`RAILWAY_RUN_UID=0`.** The image runs as a non-root user, but Railway mounts volumes as root, so without this variable
   the app cannot write to `/data`.
4. **Secrets as variables, not in the repo or image:** `PARAM2_API_KEY`, `OFFICER_API_KEY`.
5. Railway's edge proxy forwards the visitor address in `X-Forwarded-For`; the container already trusts it
   (`--proxy-headers`), so rate limits are per visitor.

## 1. API on Railway

Dashboard route (no CLI needed):

1. **New Project -> Deploy from GitHub repo** -> pick `Nabhaan10/PolyDesk`.
2. Open the service -> **Settings -> Source -> Root Directory = `backend`**. Railway then builds `backend/Dockerfile` and reads
   `backend/railway.json` (health check `/api/health`, one replica).
3. **Settings -> Volumes -> Add Volume**, mount path **`/data`**.
4. **Variables** (add these):

   | Variable | Value |
   |---|---|
   | `PARAM2_API_KEY` | your BharatGen key |
   | `OFFICER_API_KEY` | a long random string, e.g. `python3 -c "import secrets;print(secrets.token_urlsafe(32))"`; this is the officer sign-in |
   | `DATA_DIR` | `/data` |
   | `RAILWAY_RUN_UID` | `0` |
   | `ALLOWED_ORIGINS` | your Vercel site, e.g. `https://polydesk.vercel.app` (comma-separated for several) |

   Do **not** set `SEED_DEMO_DATA` (the service starts empty).
5. **Settings -> Networking -> Generate Domain.** Note the URL, e.g. `https://polydesk-api-production.up.railway.app`.

CLI route (same result): `npm i -g @railway/cli`, `railway login`, `railway init`, `railway up` from `backend/`, then set the
variables with `railway variables --set "NAME=value"` and add the volume in the dashboard.

## 2. Frontend on Vercel

```bash
cd frontend
vercel login
vercel link                      # root directory = frontend
vercel env add VITE_API_BASE_URL production    # value: https://<railway-domain>/api
vercel                           # preview deploy first; check it
vercel --prod                    # production, once the preview looks right
```

`VITE_API_BASE_URL` is read at build time, so redeploy after changing it. After you know the final Vercel domain, put it in
the API's `ALLOWED_ORIGINS` (add your custom domain too, comma-separated), otherwise the browser blocks the site's API calls.

## 3. Check it works

1. Open the Vercel URL: the landing page loads and the headline cycles through the languages.
2. Sign up, file a complaint, open **My complaints**: it appears.
3. `https://<railway-domain>/api/health` returns `{"status":"ok"}`; `https://<railway-domain>/api/stats` returns 401.
4. Open `https://<vercel-domain>/#/officer` and sign in with the officer key.
5. Redeploy the API service and confirm the complaint is still there (proves the volume works).

## Backups and limits

- Railway Volumes support manual and scheduled **backups** (Volume -> Backups): turn them on, it holds all users and complaints.
- Moving users/complaints to a managed database (for example Railway Postgres) is the right next step before real traffic,
  and removes the one-replica rule.
- Rate limits and in-flight sessions reset when the container restarts.

## Rollback

Vercel: promote the previous deployment from the dashboard (`vercel rollback`). Railway: Deployments -> choose the earlier
deployment -> Redeploy. Data on the volume is untouched by either.
