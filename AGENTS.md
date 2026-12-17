# AGENTS.md — PolyDesk (BharatGen Embeddathon 2026)

## 1. Mission & Non-Negotiable Hackathon Rules
We are building **PolyDesk**, a Multilingual Municipal Grievance Deduplicator & Auto-Router for the BharatGen Embeddathon 2026 (Techfest, IIT Bombay).

**CRITICAL COMPLIANCE RULES (VIOLATION = DISQUALIFICATION):**
1. **ONE AI MODEL ONLY:** `Param 2 Embedding` (via the official BharatGen API) is the **ONLY** AI/ML model allowed inside the running product.
2. **NO LLMs, NO RE-RANKERS, NO OTHER EMBEDDERS:** Do NOT use OpenAI, Gemini, HuggingFace local models, SentenceTransformers, Whisper, translation APIs, or any secondary ML classifier.
3. **NO TEXT GENERATION:** The product must strictly retrieve, route, cluster, deduplicate, and display existing text—never generate new text.
4. **TRANSPARENT MODEL CALLS:** Every single call to the Param 2 Embedding API must go through `backend/embedder.py` and be logged so we can document every model call in `README.md`.
5. **MATH-ONLY PIPELINE:** All routing, deduplication, clustering, search, and 2D visualization must use pure math (`numpy` cosine similarity, centroid averaging, and `scikit-learn` PCA for 2D coordinates).

---

## 2. Core Features (3 Embedding Capabilities in One Product)

### A. Zero-LLM Department Auto-Routing
- Maintain 6 municipal departments:
  1. `Water Supply`
  2. `Roads & Potholes`
  3. `Streetlights & Electricity`
  4. `Waste & Sanitation`
  5. `Drainage & Flooding`
  6. `Public Safety & Parks`
- Each department has 5–6 multilingual few-shot prototype descriptions pre-embedded at startup and averaged into a normalized **department centroid vector**.
- When a new complaint arrives (in English, Hindi, Malayalam, Tamil, Marathi, or code-mixed text), embed it via `Param 2 Embedding` and compute cosine similarity against all 6 centroids.
- Assign the highest-scoring department + display the confidence score and top-2 runner-up scores.

### B. Cross-Lingual Deduplication & Priority Escalation
- Compare the incoming complaint's embedding against the **representative centroid** of every existing active issue cluster (optionally filtered by ward/area or global).
- If `cosine_similarity >= DEDUP_THRESHOLD` (default `0.78`, adjustable via UI slider):
  - **Merge** the complaint into that existing cluster.
  - Increment `citizens_affected` count and update the cluster centroid (running mean, re-normalized).
  - Auto-escalate priority: `1–2 = Low`, `3–4 = Medium`, `5–7 = High`, `8+ = Critical`.
  - Show all linked multilingual complaints inside the cluster card (e.g., Malayalam + Hindi + Tamil + English complaints grouped as 1 civic issue).
- Otherwise, create a **new issue cluster**.

### C. Cross-Lingual Officer Search + 2D Semantic Map
- **Semantic Search:** An officer types a query in English (or any Indian language) like *"water pipe burst"* and retrieves matching clusters/complaints originally filed in Malayalam, Hindi, Tamil, or Marathi, ranked by cosine similarity.
- **2D Semantic Cluster Map:** Run `sklearn.decomposition.PCA(n_components=2)` on all stored complaint embeddings to plot an interactive 2D scatter chart in the UI, color-coded by department, visually proving that complaints in different Indian languages land in the same semantic neighborhood.

---

## 3. Technical Architecture & API Integration

### Environment Variables (`.env`)
```env
PARAM2_API_KEY=<your-bharatgen-api-key>
PARAM2_API_URL=https://api.bharatgen.com/v1/embeddings   # Update to exact URL from BharatGen email
PARAM2_MODEL_NAME=param-2-embedding                      # Update to exact model ID from BharatGen email
DEDUP_THRESHOLD=0.78
```

```