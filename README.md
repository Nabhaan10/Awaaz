# Awaaz

**Zero-LLM Multilingual Municipal Grievance Deduplicator & Auto-Router**  
Built for **BharatGen Embeddathon 2026 (Techfest, IIT Bombay)** — powered exclusively by **Param 2 Embedding**.

---

## Product overview

Awaaz is a complaint desk for ordinary citizens and the municipal staff who serve them.

**Citizens** (a normal website: landing page, log in / sign up, history; an account is optional)
- A landing page with an animated background and the headline "Tell us what is wrong" cycling through all five languages, then report a problem in Hindi, Marathi, Tamil, Malayalam, English or a mix (`?lang=ta` links open in a chosen language; `?theme=dark|light` sets the theme).
- **Accounts (optional):** sign up with name, email and password; every report made while signed in, and every "I am affected too", is saved to **My complaints** with live progress, status filters and search. Reporting still works without an account. Passwords are stored as salted scrypt hashes, session tokens only as SHA-256 hashes, logins are rate-limited per IP and per email, and a citizen can delete their account (their reports stay as anonymous records).
- Get a complaint number and see plain progress: *Received, Work started, Fixed*.
- If the same problem is already reported nearby, they are told in plain words and can **add their voice** instead of filing a duplicate. Supporting an issue costs no model call, and supporting a "fixed" issue reopens it.
- Browse problems reported near them, and tap **I am affected too**.
- Citizens never see scores, thresholds, model names or other citizens' names, and phone numbers and e-mail addresses in shared text are masked.

**Officers** (`/#/officer`, behind an access key)
- A prioritised list of *issues* (not raw complaints), with people-affected counts, status and department changes.
- *Needs your check*: complaints the system was unsure how to route; each choice improves future routing.
- Where problems are (area and language heatmaps), cross-language search, CSV download, and bulk import of older complaints.

**Engineering view** (`/#/internal`, same key, not linked anywhere): the 2D semantic map and the full Param 2 call log used for the hackathon documentation.

### Running it as a product

Full deployment guide (Vercel frontend + containerised API with a persistent volume): [`docs/DEPLOY.md`](docs/DEPLOY.md).

1. `cp .env.example .env`, set `PARAM2_API_KEY`, a long random `OFFICER_API_KEY` and your real `ALLOWED_ORIGINS`.
2. Leave `SEED_DEMO_DATA` unset: the service starts empty (departments only, no sample complaints). For a demo, set `SEED_DEMO_DATA=true`.
3. Mount persistent storage at `DATA_DIR`.
4. Run the API behind HTTPS and serve the built frontend (`npm run build`) from the same site (so `/api` is same-origin).

Citizen account endpoints: `POST /api/auth/register`, `/login`, `/logout`, `/delete-account`, `GET /api/auth/me`, `GET /api/me/complaints?status=&q=` (Bearer token). Password reset by e-mail is not built yet: it needs an e-mail provider.

Built-in protections: officer routes fail closed without the key; public endpoints are rate-limited per visitor; citizens cannot change matching strictness; if the Param 2 service is unavailable the citizen sees a friendly "try again" message and nothing is stored (it never silently switches to offline vectors); the reset endpoint is disabled outside demo mode.

> **Translations:** the UI strings in `frontend/src/i18n.jsx` are static, human-written text (no translation API), but they should be reviewed by native speakers of each language before a public launch. Complaint text itself is never translated: it is matched by meaning.

---

## Compliance & Architecture Guardrails

1. **One AI Model Only:** `Param 2 Embedding` (via BharatGen API) is the **ONLY** AI/ML model used anywhere in the product.
2. **Zero LLMs / Zero Secondary Models:** No OpenAI, Gemini, HuggingFace local models, SentenceTransformers, Whisper, translation APIs, or re-rankers.
3. **Zero Text Generation:** Awaaz strictly embeds, routes, clusters, deduplicates, searches, and displays citizen-submitted text.
4. **Single Logged Model Boundary:** Every embedding call flows strictly through [`backend/embedder.py`](backend/embedder.py) and is persisted to `backend/data/model_calls.json` and displayed in the live UI.
5. **Math-Only Pipeline:** Department routing, cosine clustering, semantic search, and 2D projection use pure math (`numpy` cosine similarity + `sklearn.decomposition.PCA(n_components=2)`).

---

## Core Capabilities

1. **Zero-LLM Department Auto-Routing (`engine.py`, `SubmitComplaint.jsx`)**
   - Maintains 6 municipal departments (`Water Supply`, `Roads & Potholes`, `Streetlights & Electricity`, `Waste & Sanitation`, `Drainage & Flooding`, `Public Safety & Parks`), each represented by an L2-normalized centroid of 6 multilingual prototypes.
   - Routes incoming English, Hindi, Malayalam, Tamil, Marathi, and code-mixed complaints and displays the assigned department confidence score alongside the **Top-2 Runner-Up Departments**.
2. **Cross-Lingual Deduplication & Priority Escalation (`ClusterBoard.jsx`)**
   - Matches incoming vectors against active cluster centroids (either **City-Wide Global** or **Same Ward Only**) at `DEDUP_THRESHOLD` (spec default `0.78`; **0.86** with a live key, see calibration below; adjustable live via the UI slider via `POST /api/clusters/recluster`).
   - Automatically escalates cluster priority from deduplicated `citizens_affected`:
     - `1–2` citizens → **Low**
     - `3–4` citizens → **Medium**
     - `5–7` citizens → **High**
     - `8+` citizens → **Critical**
3. **Cross-Lingual Officer Search & 2D PCA Semantic Map (`SemanticSearch.jsx`, `EmbeddingMap.jsx`)**
   - Officers query in any language and retrieve ranked multilingual matches by cosine similarity.
   - `sklearn.decomposition.PCA(n_components=2)` projects all complaint embeddings and department centroids onto an interactive 2D scatter map.

---

## Engineering notes: feature endpoints

Officer-only endpoints require the `X-Officer-Key` header; the citizen endpoints below are public and rate-limited.

All of these are math-only on top of Param 2 vectors: no LLM, no text generation, no second model.

| Feature | Endpoint | Model calls | What it does |
| :--- | :--- | :---: | :--- |
| **"Already reported?" hint** | `POST /api/complaints/preview` (public) | 1 | While a citizen types, finds existing issues the complaint would join, using the exact merge rule, and returns only a plain title and people count (never scores). |
| **Track / nearby / "I am affected too"** | `GET /api/track/{id}`, `GET /api/public/issues`, `POST /api/issues/{id}/support` (public) | 0 | Citizen status page, local problem board, and adding one more report to an issue by reusing its stored vector. Output is redacted and contains no names. |
| **Officer feedback learning** | `POST /api/complaints/{id}/department` | 0 | Officer corrects a routing; that department's centroid is updated by an online mean (`normalize(c·w + v)`), so the router improves from corrections. Reports centroid shift and whether the complaint would now auto-route correctly. |
| **Review queue** | `GET /api/review-queue` | 0 | Routings that are low-confidence or ambiguous (top-2 departments within `ROUTING_MARGIN_THRESHOLD`), weakest first. |
| **More like this / Related issues** | `GET /api/complaints/{id}/similar`, `GET /api/clusters/{id}/related` | 0 | Nearest complaints and clusters from cached vectors, for merge review and context. |
| **Insights** | `GET /api/insights` | 0 | Ward × department and language × department heatmaps, ward hotspots, cross-lingual cluster highlights, and cohesion alerts (cluster members that drifted from their centroid). |
| **Work-order CSV export** | `GET /api/export/clusters.csv` | 0 | One row per cluster (filterable); formula-injection-safe because citizen text is untrusted. |
| **Bulk import** | `POST /api/complaints/bulk` | 1 | Up to 200 legacy tickets embedded in a single batched call, then routed and deduplicated. |

Also fixed in the same change: a merged cluster's centroid previously excluded the vector that had just been merged (it was not the running mean the spec requires); mutating endpoints are now serialised with a write lock so concurrent submissions cannot lose writes.

---

## Every Model Call Logged (`backend/embedder.py`)

`backend/embedder.py` is the **sole** module calling the Param 2 `/v1/embeddings` API. Every call logs `call_id`, `timestamp`, `purpose`, `model`, `mode` (`param2_api` or `demo_local`), `endpoint`, `batch_size`, `input_chars`, `dimensions`, `latency_ms`, `tokens_used`, `status`, `error`, and `text_previews`.

| Call Site | File / Endpoint | `purpose` Tag | Batch Size | When Triggered |
| :--- | :--- | :--- | :---: | :--- |
| Department Prototypes | `engine.build_department_centroids` | `seed_department_prototypes` | 36 | Startup seed / `POST /api/seed/reset` |
| Initial Multilingual Corpus | `main.initialize_or_seed` | `seed_initial_complaints` | 48 | First boot / `POST /api/seed/reset` |
| Citizen Complaint Intake | `POST /api/complaints` | `submit_citizen_complaint` | 1 | Every new citizen submission |
| Officer Cross-Lingual Search | `POST /api/search` | `officer_search` | 1 | Every semantic search query |
| "Already reported?" hint (dry-run) | `POST /api/complaints/preview` | `preview_duplicate_check` | 1 | Citizen pauses typing; persists nothing |
| Bulk Ticket Import | `POST /api/complaints/bulk` | `bulk_import_complaints` | 1–200 | One batched call per import, never one per row |
| Live API Probe | `scripts/probe_param2.py` | `api_probe` | 3 | Manual / CI `live-api-probe` job |
| Eval: Routing Benchmark | `eval/evaluate.py` | `eval_routing_batch` | 24 | Running `python eval/evaluate.py` |
| Eval: Dedup Left Texts | `eval/evaluate.py` | `eval_dedup_left` | 16 | Running `python eval/evaluate.py` |
| Eval: Dedup Right Texts | `eval/evaluate.py` | `eval_dedup_right` | 16 | Running `python eval/evaluate.py` |
| Eval: Single Query Latency | `eval/evaluate.py` | `eval_single_latency` | 1 (x5) | Running `python eval/evaluate.py` |
| Eval report: Routing Queries | `eval/report.py` | `eval_report_routing` | 30 | Running `python eval/report.py` |
| Eval report: Pair Texts A | `eval/report.py` | `eval_report_pairs_a` | 32 | Running `python eval/report.py` |
| Eval report: Pair Texts B | `eval/report.py` | `eval_report_pairs_b` | 32 | Running `python eval/report.py` |

> **Zero-model-call features:** officer department correction, review queue, related clusters, "more like this", insights heatmaps, CSV export, threshold re-clustering and the 2D PCA map all reuse cached vectors in `backend/data/embeddings.npy` and make **0** embedding calls. A CI test asserts that every `purpose=` tag in code is documented in this table.

> Note: Adjusting the `DEDUP_THRESHOLD` slider (`POST /api/clusters/recluster`) and rendering the 2D PCA map (`GET /api/embeddings/2d`) reuse cached NumPy vectors (`backend/data/embeddings.npy`) and make **0** embedding API calls.

---

## Quickstart

### 1. Environment Configuration
`.env` is gitignored. Update `PARAM2_API_URL` and `PARAM2_MODEL_NAME` in `.env` with the exact endpoint and model ID from your BharatGen email (see `.env.example` for template):
```env
PARAM2_API_KEY=<your-bharatgen-api-key>
PARAM2_API_URL=https://api-3cf4b59f.bharatgen.com/v1/embeddings
PARAM2_MODEL_NAME=param2-embedding
# DEDUP_THRESHOLD is optional: 0.86 with a live key, 0.78 offline
```

### 2. Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 3. Frontend (React + Vite + Tailwind CSS)
```bash
cd frontend
npm install
npm run dev
```

### 4. Evaluation
```bash
python eval/evaluate.py
```

---

### Check your key (optional)

```bash
export PARAM2_API_KEY=...   # or put it in the gitignored .env
python scripts/probe_param2.py   # exit 0 only when the live API answers
```
In CI, add the repo secrets `PARAM2_API_KEY` and `PARAM2_API_URL` to enable the `live-api-probe` job.

---

## Evaluation

Everything is in this repo: the labelled test set ([`eval/test_dataset.json`](eval/test_dataset.json): 30 complaints and 32 pairs in English, Hindi, Marathi, Tamil, Malayalam and code-mixed text), the code ([`eval/report.py`](eval/report.py)), and **every test query with what Awaaz returned and whether it was right** in [`eval/RESULTS.md`](eval/RESULTS.md). Regenerate it with `python eval/report.py` (uses the live Param 2 API when `PARAM2_API_KEY` is set).

**Awaaz (Param 2 Embedding + cosine similarity) vs plain keyword search** (word overlap in pure Python, no model), live Param 2 run:

| Task | Awaaz | Keyword search |
| :-- | :--: | :--: |
| Route a complaint to the right department | **96.7%** (29/30) | 73.3% (22/30); 6 had no match |
| Spot duplicate complaints across languages (F1) | **100%** (16/16 found, 0 false alarms) | 0% at a normal cut-off; best case 66.7% only by calling every pair a duplicate |
| Cross-language search: right match ranked first | **75%** (12/16) | 6% (1/16) |
| Cross-language search: right match in top 3 | **100%** (16/16) | 6% (1/16) |

Routing by language, Awaaz vs keyword: Marathi 4/4 vs 0/4, Tamil 4/4 vs 3/4, Malayalam 5/5 vs 4/5, Hindi 7/7 vs 6/7, English 6/7 vs 6/7, code-mixed 3/3 vs 3/3. The one routing miss (an open manhole, labelled Roads, sent to Drainage) was flagged for an officer to check.

Honest limits: the data set is small and written by the team, so read it as direction, not a benchmark; the thresholds were tuned on it (see below); the keyword baseline is intentionally simple, and the fixed keyword cut-off is 0.30 word overlap. The baseline is evaluation-only and never runs inside the product, so Param 2 remains the only model.

## Evaluation Results (live Param 2)

Measured with `python eval/evaluate.py` and a real API key on `eval/test_dataset.json` (62 labeled cases: 30 routing and 32 duplicate pairs, half of them hard negatives from the same department or place, across EN, HI, ML, TA, MR and code-mixed text). Latencies depend on network.

- **Active Embedding Mode**: `param2_api` (`param2-embedding`)
- **Total Labeled Cases**: `62` (30 routing + 32 dedup pairs)
- **DEDUP_THRESHOLD**: `0.86`

| Metric | Score | Details |
| :--- | :---: | :--- |
| **Routing Accuracy** | **96.7%** | 29 / 30 complaints routed to correct department |
| **Review-Queue Safety Net** | **1 / 1** | misroutes auto-flagged for officer review (4 of 30 flagged) |
| **Dedup Precision** | **100.0%** | TP=16, FP=0 |
| **Dedup Recall** | **100.0%** | TP=16, FN=0 |
| **Dedup F1 Score** | **100.0%** | Harmonic mean across cross-lingual pairs |
| **Avg Single-Complaint Latency** | **187.59 ms** | 1 text via `embedder.py` |
| **Batch Routing Latency** | **1037.04 ms** | 30 multilingual texts |
| **Total Logged Model Calls** | **9** | 135 texts embedded |

| Language | Routing Correct | Routing Accuracy |
| :--- | :---: | :---: |
| `EN` | 6 / 7 | 85.7% |
| `HI` | 7 / 7 | 100.0% |
| `ML` | 5 / 5 | 100.0% |
| `TA` | 4 / 4 | 100.0% |
| `MR` | 4 / 4 | 100.0% |
| `CODE-MIXED` | 3 / 3 | 100.0% |

### How the defaults were calibrated

Real Param 2 vectors sit on a higher cosine scale than the offline `demo_local` fallback, so the defaults depend on the mode (explicit `.env` values always win):

| Setting | Live default | Demo default | Evidence (live vectors) |
| :--- | :---: | :---: | :--- |
| `DEDUP_THRESHOLD` | **0.86** | 0.78 (spec) | True duplicate pairs score >= 0.872. The hardest negative scores 0.842 (pothole vs broken footpath tiles on the same road). 0.78 let 3 of 16 negatives merge (F1 91%); 0.86 sits in the gap with 0 errors. |
| `ROUTING_MARGIN_THRESHOLD` | **0.035** | 0 (off) | Top-department scores span only 0.75-0.91, so an absolute confidence threshold (0.28) never fires. The top-2 gap does: the one misroute has a gap of 0.012. 4 of 30 routings are flagged, including the misroute. |

Caveat: 32 pairs is a small sample, and the gap between the hardest negative (0.842) and the weakest duplicate (0.872) is narrow. Re-run `python eval/evaluate.py` and adjust `DEDUP_THRESHOLD` (or use the UI slider) as the real complaint corpus grows.

---

## Languages tested

English, Hindi (हिन्दी), Marathi (मराठी), Tamil (தமிழ்), Malayalam (മലയാളം), and code-mixed text (for example Hindi written with English words). Per-language routing results are in the evaluation table above. We did not test the other scheduled languages.

## Credits

**Team Awaaz**
- RAZIN M
- Nabaan Abudullah

**Built with:** [Param 2 Embedding](https://bharatgen.com) by BharatGen (the only AI model in the product), FastAPI, NumPy and scikit-learn (PCA), React, Vite and Tailwind CSS. Interface layouts were explored with Google Stitch; no AI-generated content appears in the running product.

Built for the BharatGen Embeddathon 2026 (Techfest, IIT Bombay).
