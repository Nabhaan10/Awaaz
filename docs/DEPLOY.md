# Deploying Awaaz

Awaaz is two pieces:

| Piece | What it is | Where it runs |
|---|---|---|
| **Frontend** (`frontend/`) | Static website (Vite build) | **Vercel** |
| **API** (`backend/`) | FastAPI container; complaints, users and vectors live in files under `/data` | **Railway or Render** (with a persistent disk mounted at `/data`) |

Why not all on Vercel: the API keeps its data in files. A serverless function has no durable disk, so accounts and
complaints would vanish between requests.

## Rules the API service must follow

1. **Exactly one instance** (`backend/railway.json` sets one replica on Railway; on Render keep the instance count at 1). Data is file-based with an
   in-process lock and rate limits are in memory; two replicas would corrupt data and split the limits.
2. **A persistent disk mounted at `/data`.** Without it, every redeploy or restart wipes all users and complaints.
3. **Railway only: `RAILWAY_RUN_UID=0`.** The image runs as a non-root user, but Railway mounts volumes as root, so without this variable
   the app cannot write to `/data`.
4. **Secrets as variables, not in the repo or image:** `PARAM2_API_KEY`, `OFFICER_API_KEY`.
5. The host's proxy (and Vercel's) forward the visitor address in `X-Forwarded-For`; the container already trusts it
   (`--proxy-headers`), so rate limits are per visitor. Do not expose the container port publicly any other way.

## 1. API host (Railway or Render)

Either works. The API needs: a persistent disk mounted at `/data`, `DATA_DIR=/data`, exactly one instance, and these variables.

| Variable | Value |
|---|---|
| `PARAM2_API_KEY` | your BharatGen key (secret) |
| `OFFICER_API_KEY` | a long random string (secret); this is the officer sign-in |
| `DATA_DIR` | `/data` |
| `ALLOWED_ORIGINS` | optional with the proxy below; needed only if the browser calls the API host directly |

Do **not** set `SEED_DEMO_DATA`. The container listens on `$PORT` (both hosts set it).

- **Render:** Web Service from `backend/` (Docker), **paid instance with a Disk mounted at `/data`**. Free instances have no persistent disk
  (everything is wiped on restart) and sleep after idle.
- **Railway:** root directory `backend`, add a Volume at `/data`, set `RAILWAY_RUN_UID=0` (volumes mount as root), generate a domain.

## 2. Frontend on Vercel (no CORS to configure)

`frontend/vercel.json` forwards `/api/*` to the API host, so the browser only talks to its own origin and CORS never applies.
**Edit the `destination` host in `frontend/vercel.json` if your API URL changes**, then redeploy. Leave `VITE_API_BASE_URL` unset.

```bash
cd frontend
vercel login && vercel link     # root directory = frontend
vercel                          # preview first
vercel --prod
```

Alternative without the proxy: set `VITE_API_BASE_URL=https://<api-host>/api` and put the Vercel domain in the API's
`ALLOWED_ORIGINS` (comma-separated, no trailing slash). Requests then are cross-origin and the API must allow the origin.

## 3. Check it works

1. Open the Vercel URL: the landing page loads and the headline cycles through the languages.
2. Sign up, file a complaint, open **My complaints**: it appears.
3. `https://<api-host>/api/health` returns `{"status":"ok"}`; `https://<api-host>/api/stats` returns 401.
4. Open `https://<vercel-domain>/#/officer` and sign in with the officer key.
5. Redeploy the API service and confirm the complaint is still there (proves the volume works).

## Backups and limits

- Turn on **disk backups/snapshots** on your host: the disk holds all users and complaints.
- Moving users/complaints to a managed database (for example Railway Postgres) is the right next step before real traffic,
  and removes the one-replica rule.
- Rate limits and in-flight sessions reset when the container restarts.

## Rollback

Vercel: promote the previous deployment from the dashboard (`vercel rollback`). Railway: Deployments -> choose the earlier
deployment -> Redeploy. Data on the volume is untouched by either.
