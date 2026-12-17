# Deploying PolyDesk

PolyDesk is two pieces:

| Piece | What it is | Where it runs |
|---|---|---|
| **Frontend** (`frontend/`) | Static website (Vite build) | **Vercel** |
| **API** (`backend/`) | FastAPI container; complaints, users and vectors live in files under `/data` | A host with a **persistent disk** (steps below use **Azure Container Apps**; Railway/Render work the same way: mount a volume at `/data`) |

Why not all on Vercel: the API keeps its data in files. A serverless function has no durable disk, so accounts and
complaints would vanish between requests.

## Rules the API container must follow

1. **Exactly one replica** (`--min-replicas 1 --max-replicas 1`). Data is file-based with an in-process lock and rate limits
   are in memory; two replicas would corrupt data and split the limits.
2. **Persistent volume mounted at `/data`.** Without it, every restart wipes all users and complaints.
3. **Reachable only through the platform's HTTPS load balancer.** The container trusts `X-Forwarded-For` to see each visitor's
   real IP (so rate limits are per visitor). Never publish port 8000 directly to the internet.
4. **Secrets as secrets, not in the image:** `PARAM2_API_KEY`, `OFFICER_API_KEY`.

## 1. API on Azure Container Apps

```bash
az login
RG=polydesk-rg; LOC=centralindia; ACR=polydeskacr$RANDOM; ENV=polydesk-env; APP=polydesk-api
az group create -n $RG -l $LOC

# build the image in Azure (no local Docker needed)
az acr create -g $RG -n $ACR --sku Basic --admin-enabled true
az acr build -r $ACR -t polydesk-api:1 backend

# persistent disk: an Azure Files share mounted at /data
SA=polydeskdata$RANDOM
az storage account create -g $RG -n $SA -l $LOC --sku Standard_LRS
KEY=$(az storage account keys list -g $RG -n $SA --query '[0].value' -o tsv)
az storage share-rm create --storage-account $SA --name polydesk-data

az containerapp env create -g $RG -n $ENV -l $LOC
az containerapp env storage set -g $RG -n $ENV --storage-name polydeskdata \
  --azure-file-account-name $SA --azure-file-account-key "$KEY" \
  --azure-file-share-name polydesk-data --access-mode ReadWrite

az containerapp create -g $RG -n $APP --environment $ENV \
  --image $ACR.azurecr.io/polydesk-api:1 \
  --registry-server $ACR.azurecr.io \
  --target-port 8000 --ingress external \
  --min-replicas 1 --max-replicas 1 \
  --secrets param2key="<your Param 2 key>" officerkey="$(python3 -c 'import secrets;print(secrets.token_urlsafe(32))')" \
  --env-vars PARAM2_API_KEY=secretref:param2key OFFICER_API_KEY=secretref:officerkey \
             ALLOWED_ORIGINS=https://<your-vercel-domain> DATA_DIR=/data
```

Then add the volume to the app (Azure CLI cannot do this on `create`): export the app YAML, add under `template`:

```yaml
    volumes:
      - name: data
        storageType: AzureFile
        storageName: polydeskdata
    containers:
      - name: polydesk-api
        volumeMounts:
          - volumeName: data
            mountPath: /data
```

and apply with `az containerapp update -g $RG -n $APP --yaml app.yaml`. Note the API URL:

```bash
az containerapp show -g $RG -n $APP --query properties.configuration.ingress.fqdn -o tsv
```

Do **not** set `SEED_DEMO_DATA` (the service starts empty). Note your `OFFICER_API_KEY` somewhere safe: it is the officer sign-in.

## 2. Frontend on Vercel

```bash
cd frontend
vercel login
vercel link                     # create/choose the project (root directory = frontend)
vercel env add VITE_API_BASE_URL production    # value: https://<api-fqdn>/api
vercel                           # preview deploy first; check it
vercel --prod                    # production, once the preview looks right
```

`VITE_API_BASE_URL` is read at build time, so redeploy after changing it. Deploying from `frontend/` means files at the
repo root (for example stray patches) are never uploaded.

Afterwards set `ALLOWED_ORIGINS` on the API to the real Vercel domain (and your custom domain, comma-separated), otherwise
the browser will block the site's API calls.

## 3. Check it works

1. Open the Vercel URL: the landing page loads and the headline cycles through the languages.
2. Sign up, file a complaint, open **My complaints**: it appears.
3. `https://<api-fqdn>/api/stats` returns 401 (officer data is locked); `https://<api-fqdn>/api/health` returns `{"status":"ok"}`.
4. `https://<vercel-domain>/#/officer` and sign in with the officer key.
5. Restart the API revision and confirm the complaint is still there (proves the volume works).

## Backups and limits

- Back up the Azure Files share (Azure Backup or `az storage file download-batch`); it holds all users and complaints.
- Azure Files is a network disk: fine for this single-replica workload, but moving users/complaints to a managed database
  (for example Postgres) is the right next step before real traffic, and removes the one-replica rule.
- Rate limits and sessions of in-flight requests reset when the container restarts.

## Rollback

Vercel: promote the previous deployment from the dashboard (`vercel rollback`). API: `az containerapp revision list` then
activate the previous revision, or redeploy the earlier image tag. Data on the volume is untouched by either.
