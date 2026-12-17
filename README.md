# PolyDesk

**Zero-LLM Multilingual Municipal Grievance Deduplicator & Auto-Router**  
Built for **BharatGen Embeddathon 2026 (Techfest, IIT Bombay)** — powered exclusively by **Param 2 Embedding**.

---

## Compliance & Architecture Guardrails

1. **One AI Model Only:** `Param 2 Embedding` (via BharatGen API) is the **ONLY** AI/ML model used anywhere in the product.
2. **Zero LLMs / Zero Secondary Models:** No OpenAI, Gemini, HuggingFace local models, SentenceTransformers, Whisper, translation APIs, or re-rankers.
3. **Zero Text Generation:** PolyDesk strictly embeds, routes, clusters, deduplicates, searches, and displays citizen-submitted text.
4. **Single Logged Model Boundary:** Every embedding call flows strictly through [`backend/embedder.py`](backend/embedder.py) and is persisted to `backend/data/model_calls.json` and displayed in the live UI.
5. **Math-Only Pipeline:** Department routing, cosine clustering, semantic search, and 2D projection use pure math (`numpy` cosine similarity + `sklearn.decomposition.PCA(n_components=2)`).

---

## Core Capabilities

1. **Zero-LLM Department Auto-Routing (`engine.py`, `SubmitComplaint.jsx`)**
   - Maintains 6 municipal departments (`Water Supply`, `Roads & Potholes`, `Streetlights & Electricity`, `Waste & Sanitation`, `Drainage & Flooding`, `Public Safety & Parks`), each represented by an L2-normalized centroid of 6 multilingual prototypes.
   - Routes incoming English, Hindi, Malayalam, Tamil, Marathi, and code-mixed complaints and displays the assigned department confidence score alongside the **Top-2 Runner-Up Departments**.
2. **Cross-Lingual Deduplication & Priority Escalation (`ClusterBoard.jsx`)**
   - Matches incoming vectors against active cluster centroids (either **City-Wide Global** or **Same Ward Only**) at `DEDUP_THRESHOLD` (default `0.78`, adjustable live via the UI slider via `POST /api/clusters/recluster`).
   - Automatically escalates cluster priority from deduplicated `citizens_affected`:
     - `1–2` citizens → **Low**
     - `3–4` citizens → **Medium**
     - `5–7` citizens → **High**
     - `8+` citizens → **Critical**
3. **Cross-Lingual Officer Search & 2D PCA Semantic Map (`SemanticSearch.jsx`, `EmbeddingMap.jsx`)**
   - Officers query in any language and retrieve ranked multilingual matches by cosine similarity.
   - `sklearn.decomposition.PCA(n_components=2)` projects all complaint embeddings and department centroids onto an interactive 2D scatter map.

---

## Every Model Call Logged (`backend/embedder.py`)

`backend/embedder.py` is the **sole** module calling the Param 2 `/v1/embeddings` API. Every call logs `call_id`, `timestamp`, `purpose`, `model`, `mode` (`param2_api` or `demo_local`), `endpoint`, `batch_size`, `input_chars`, `dimensions`, `latency_ms`, `tokens_used`, `status`, `error`, and `text_previews`.

| Call Site | File / Endpoint | `purpose` Tag | Batch Size | When Triggered |
| :--- | :--- | :--- | :---: | :--- |
| Department Prototypes | `engine.build_department_centroids` | `seed_department_prototypes` | 36 | Startup seed / `POST /api/seed/reset` |
| Initial Multilingual Corpus | `main.initialize_or_seed` | `seed_initial_complaints` | 48 | First boot / `POST /api/seed/reset` |
| Citizen Complaint Intake | `POST /api/complaints` | `submit_citizen_complaint` | 1 | Every new citizen submission |
| Officer Cross-Lingual Search | `POST /api/search` | `officer_search` | 1 | Every semantic search query |
| Eval: Routing Benchmark | `eval/evaluate.py` | `eval_routing_batch` | 24 | Running `python eval/evaluate.py` |
| Eval: Dedup Left Texts | `eval/evaluate.py` | `eval_dedup_left` | 16 | Running `python eval/evaluate.py` |
| Eval: Dedup Right Texts | `eval/evaluate.py` | `eval_dedup_right` | 16 | Running `python eval/evaluate.py` |
| Eval: Single Query Latency | `eval/evaluate.py` | `eval_single_latency` | 1 (x5) | Running `python eval/evaluate.py` |

> Note: Adjusting the `DEDUP_THRESHOLD` slider (`POST /api/clusters/recluster`) and rendering the 2D PCA map (`GET /api/embeddings/2d`) reuse cached NumPy vectors (`backend/data/embeddings.npy`) and make **0** embedding API calls.

---

## Quickstart

### 1. Environment Configuration
`.env` is gitignored. Update `PARAM2_API_URL` and `PARAM2_MODEL_NAME` in `.env` with the exact endpoint and model ID from your BharatGen email (see `.env.example` for template):
```env
PARAM2_API_KEY=<your-bharatgen-api-key>
PARAM2_API_URL=https://api-3cf4b59f.bharatgen.com/v1/embeddings
PARAM2_MODEL_NAME=param2-embedding
DEDUP_THRESHOLD=0.78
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

## Evaluation Results

Measured with `python eval/evaluate.py` on `eval/test_dataset.json` (40 labeled cases across EN, HI, ML, TA, MR, and code-mixed text). Because the placeholder hostname `api.bharatgen.com` in `.env` is unreachable until updated with the exact BharatGen event URL, the run below logged the initial DNS probe failure and evaluated in transparent `demo_local` math fallback mode:

- **Active Embedding Mode**: `demo_local` (`param2-embedding`)
- **Total Labeled Cases**: `40` (24 routing + 16 dedup pairs)
- **DEDUP_THRESHOLD**: `0.78`

| Metric | Score | Details |
| :--- | :---: | :--- |
| **Routing Accuracy** | **100.0%** | 24 / 24 complaints routed to correct department |
| **Dedup Precision** | **100.0%** | TP=8, FP=0 |
| **Dedup Recall** | **100.0%** | TP=8, FN=0 |
| **Dedup F1 Score** | **100.0%** | Harmonic mean across cross-lingual pairs |
| **Avg Single-Complaint Latency** | **0.22 ms** | 1 text via `embedder.py` |
| **Batch Routing Latency** | **7.14 ms** | 24 multilingual texts |
| **Total Logged Model Calls** | **10** | 133 texts embedded |

| Language | Routing Correct | Routing Accuracy |
| :--- | :---: | :---: |
| `EN` | 6 / 6 | 100.0% |
| `HI` | 6 / 6 | 100.0% |
| `ML` | 4 / 4 | 100.0% |
| `TA` | 3 / 3 | 100.0% |
| `MR` | 3 / 3 | 100.0% |
| `CODE-MIXED` | 2 / 2 | 100.0% |

---

## Build Phases

| Phase | Goal | Status |
| :--- | :--- | :---: |
| **1. Foundation & API verification** | `scripts/probe_param2.py` live-key probe (via `embedder.py`, no fallback), pytest suite, compliance guards, CI (lint, matrix tests, eval, API smoke, frontend build, gitleaks, pip-audit, npm audit, CodeQL), transport-error fallback fix | in review |
| **2. Live Param 2 integration** | Point at the exact BharatGen endpoint, re-seed with real vectors, re-calibrate `DEDUP_THRESHOLD` / routing threshold on `eval/test_dataset.json`, regenerate the model-call table from the real log, retire the `demo_local` lexicon for the submission build | planned |
| **3. Product polish & submission** | UI/e2e checks (Playwright), search/map tuning on live vectors, perf + error states, final README call-log table, demo script and deck | planned |

### Phase 1: verify your key
```bash
export PARAM2_API_KEY=...   # or put it in the gitignored .env
export PARAM2_API_URL=...   # exact URL from the BharatGen email
python scripts/probe_param2.py   # exit 0 only when the live API answers
pytest
```
In CI, add repo secrets `PARAM2_API_KEY` and `PARAM2_API_URL` to enable the `live-api-probe` job.
