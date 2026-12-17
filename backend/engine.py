"""Core math-only Awaaz vector intelligence engine (per AGENTS.md):
1. Script & code-mixed language detection (EN, HI, ML, TA, MR, code-mixed)
2. Centroid-based department routing (+ Top-2 runner-ups)
3. Online & batch cosine clustering for cross-lingual deduplication (global or ward-scoped)
4. Priority escalation: 1-2=Low, 3-4=Medium, 5-7=High, 8+=Critical
5. Cross-lingual semantic search
6. scikit-learn PCA(n_components=2) 2D semantic cluster projection
"""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timezone
from typing import Any

import numpy as np
from sklearn.decomposition import PCA

from config import settings
from embedder import embedder
from models import (
    ClusterSummary,
    ComplaintRecord,
    DepartmentCentroid2D,
    DepartmentScore,
    EmbeddingMapResponse,
    EmbeddingPoint2D,
    MatchScope,
    NearbyCluster,
    PriorityLevel,
    SearchResultItem,
)

# Characteristic Marathi markers inside Devanagari script
_MARATHI_MARKERS = (
    "ळ", "आहे", "आहेत", "नाही", "येथे", "येत", "झाले", "होत", "करावी",
    "रस्ता", "रस्त्यावर", "खड्डे", "पाणी", "दाखला", "प्रलंबित", "कोंडी",
    "फूटपाथ", "मॅनहोल", "प्रभाग", "उद्यान", "झोके", "कंपाऊंड", "पाईपलाईन",
)

# Romanized Indic tokens indicating code-mixed text (Hinglish, Tanglish, Manglish, etc.)
_CODE_MIXED_TOKENS = {
    "hai", "hain", "nahi", "nahin", "mein", "pe", "bahut", "paani", "pani", "sadak",
    "khadda", "gaddha", "bijli", "kachra", "naali", "chowk", "ho", "raha", "rahi", "toote",
    "irukku", "aagiduchu", "illa", "illai", "kuzhi", "thanni", "la", "periya",
    "aanu", "veezhum", "kettikkidakkunnu", "il", "valiya", "avastha",
}


_WARD_PATTERN = re.compile(r"^(?:ward|w)\s*[-_#.:]*\s*(\d+)(?:\s+(.*))?$", re.IGNORECASE)
_ZONE_SECTOR_PATTERN = re.compile(r"^(zone|sector)\s*[-_#.:]*\s*(\d+)(?:\s+(.*))?$", re.IGNORECASE)


def normalize_ward(raw: str | None) -> str:
    """Normalize ward/area strings consistently (e.g. 'ward12', 'WARD-12' -> 'Ward 12')."""
    cleaned = " ".join((raw or "").split()).strip()
    if not cleaned:
        return "Ward 1"

    if cleaned.isdigit():
        return f"Ward {int(cleaned)}"

    ward_match = _WARD_PATTERN.match(cleaned)
    if ward_match:
        num = int(ward_match.group(1))
        suffix = (ward_match.group(2) or "").strip()
        return f"Ward {num}" + (f" {suffix.title()}" if suffix else "")

    zs_match = _ZONE_SECTOR_PATTERN.match(cleaned)
    if zs_match:
        kind = zs_match.group(1).title()
        num = int(zs_match.group(2))
        suffix = (zs_match.group(3) or "").strip()
        return f"{kind} {num}" + (f" {suffix.title()}" if suffix else "")

    return cleaned


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def l2_normalize_vector(vec: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vec))
    if norm < 1e-12:
        return vec.astype(np.float32)
    return (vec / norm).astype(np.float32)


def detect_language(text: str, declared: str = "auto") -> str:
    """Detect language across EN, HI, ML, TA, MR, and code-mixed using Unicode & token sets."""
    if declared and declared != "auto":
        return declared

    for ch in text:
        code = ord(ch)
        if 0x0B80 <= code <= 0x0BFF:
            return "ta"
        if 0x0D00 <= code <= 0x0D7F:
            return "ml"

    has_devanagari = any(0x0900 <= ord(ch) <= 0x097F for ch in text)
    if has_devanagari:
        if any(marker in text for marker in _MARATHI_MARKERS):
            return "mr"
        return "hi"

    words = set(re.findall(r"[a-zA-Z]+", text.lower()))
    if len(words & _CODE_MIXED_TOKENS) >= 2:
        return "code-mixed"

    return "en"


def build_department_centroids(departments: list[dict[str, Any]]) -> np.ndarray:
    """Embed all department prototypes via embedder.py and average into normalized centroids (K, D)."""
    all_texts: list[str] = []
    slices: list[tuple[int, int]] = []
    cursor = 0

    for dept in departments:
        protos = dept["prototypes"]
        all_texts.extend(protos)
        slices.append((cursor, cursor + len(protos)))
        cursor += len(protos)

    proto_vectors = embedder.embed_texts(all_texts, purpose="seed_department_prototypes")
    centroids = []
    for start, end in slices:
        mean_vec = np.mean(proto_vectors[start:end], axis=0)
        centroids.append(l2_normalize_vector(mean_vec))

    return np.vstack(centroids).astype(np.float32)


def route_embedding(
    vec: np.ndarray,
    centroids: np.ndarray,
    departments: list[dict[str, Any]],
) -> tuple[str, str, float, bool, list[DepartmentScore], list[DepartmentScore]]:
    """Route a normalized complaint vector to top centroid + return top-2 runner-up scores."""
    scores_arr = centroids @ vec
    ranked_indices = np.argsort(-scores_arr)

    ranked_scores = [
        DepartmentScore(
            department_id=departments[idx]["id"],
            department_name=departments[idx]["name"],
            score=round(float(scores_arr[idx]), 4),
        )
        for idx in ranked_indices
    ]

    top = ranked_scores[0]
    runner_ups = ranked_scores[1:3]
    margin = top.score - ranked_scores[1].score if len(ranked_scores) > 1 else top.score
    needs_review = top.score < settings.routing_confidence_threshold or margin < settings.routing_margin_threshold
    return top.department_id, top.department_name, top.score, needs_review, ranked_scores, runner_ups


def compute_priority(citizens_affected: int) -> PriorityLevel:
    """Exact priority escalation tiers from AGENTS.md: 1-2=Low, 3-4=Medium, 5-7=High, 8+=Critical."""
    if citizens_affected >= 8:
        return "Critical"
    if citizens_affected >= 5:
        return "High"
    if citizens_affected >= 3:
        return "Medium"
    return "Low"


def _snippet(text: str, limit: int = 96) -> str:
    """First `limit` characters of existing text, cut at a word boundary (never generated)."""
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    cut = text[:limit]
    space = cut.rfind(" ")
    return (cut[:space] if space >= limit // 2 else cut).rstrip(" ,.;:-") + "…"


def _make_canonical_title(complaints: list[ComplaintRecord]) -> str:
    """Strictly select an existing complaint snippet (never generate new text)."""
    for item in complaints:
        if item.detected_language == "en":
            return _snippet(item.text)
    return _snippet(complaints[0].text)


def assign_complaint_to_cluster(
    complaint_vec: np.ndarray,
    complaint: ComplaintRecord,
    clusters: list[dict[str, Any]],
    cluster_centroids: np.ndarray | None,
    all_complaints: list[dict[str, Any]],
    all_embeddings: np.ndarray,
    threshold: float | None = None,
    match_scope: MatchScope = "global",
) -> tuple[dict[str, Any], np.ndarray, bool]:
    """Attach a complaint to the closest cosine cluster (global or ward-filtered) or create one."""
    sim_threshold = threshold if threshold is not None else settings.dedup_threshold

    best_idx = -1
    best_sim = -1.0
    ward_norm = complaint.ward.strip().lower()

    if cluster_centroids is not None and len(clusters) > 0:
        sims = cluster_centroids @ complaint_vec
        for idx in np.argsort(-sims):
            cand_cluster = clusters[idx]
            if match_scope == "ward":
                cluster_wards = {w.strip().lower() for w in cand_cluster.get("wards_affected", [])}
                if ward_norm not in cluster_wards:
                    continue

            sim = float(sims[idx])
            if sim >= sim_threshold:
                best_idx = int(idx)
                best_sim = sim
                break

    complaint_lookup = {c["id"]: c for c in all_complaints}
    complaint_lookup[complaint.id] = complaint.model_dump()
    idx_lookup = {c["id"]: i for i, c in enumerate(all_complaints)}
    # The incoming complaint will occupy the next row of `all_embeddings`; include it so the
    # running-mean centroid actually contains the vector that was just merged.
    idx_lookup[complaint.id] = len(all_complaints)

    if best_idx >= 0:
        target = clusters[best_idx]
        target["complaint_ids"].append(complaint.id)
        complaint.cluster_id = target["cluster_id"]
        complaint.is_duplicate = True
        complaint.duplicate_similarity = round(best_sim, 4)

        member_indices = [idx_lookup[cid] for cid in target["complaint_ids"] if cid in idx_lookup]
        member_vecs = all_embeddings[member_indices]
        new_centroid = l2_normalize_vector(np.mean(member_vecs, axis=0))
        cluster_centroids[best_idx] = new_centroid

        member_records = [ComplaintRecord(**complaint_lookup[cid]) for cid in target["complaint_ids"]]
        langs = sorted({m.detected_language for m in member_records})
        wards = sorted({m.ward for m in member_records})
        pair_sims = member_vecs @ new_centroid

        target["canonical_title"] = _make_canonical_title(member_records)
        target["citizens_affected"] = len(member_records)
        target["languages_present"] = langs
        target["wards_affected"] = wards
        target["avg_similarity"] = round(float(np.mean(pair_sims)), 4)
        target["priority"] = compute_priority(len(member_records))
        target["updated_at"] = utc_now_iso()
        return target, cluster_centroids, True

    new_cluster_id = f"CLU-{uuid.uuid4().hex[:6].upper()}"
    complaint.cluster_id = new_cluster_id
    complaint.is_duplicate = False
    complaint.duplicate_similarity = 1.0

    new_cluster = {
        "cluster_id": new_cluster_id,
        "canonical_title": _make_canonical_title([complaint]),
        "department_id": complaint.department_id,
        "department_name": complaint.department_name,
        "priority": compute_priority(1),
        "citizens_affected": 1,
        "languages_present": [complaint.detected_language],
        "wards_affected": [complaint.ward],
        "avg_similarity": 1.0,
        "complaint_ids": [complaint.id],
        "created_at": complaint.created_at,
        "updated_at": complaint.created_at,
        "status": complaint.status,
    }
    clusters.append(new_cluster)
    if cluster_centroids is None or cluster_centroids.size == 0:
        updated_centroids = complaint_vec.reshape(1, -1).astype(np.float32)
    else:
        updated_centroids = np.vstack([cluster_centroids, complaint_vec.reshape(1, -1)]).astype(np.float32)

    return new_cluster, updated_centroids, False


def recluster_all_complaints(
    all_complaints: list[dict[str, Any]],
    all_embeddings: np.ndarray,
    threshold: float,
    match_scope: MatchScope = "global",
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], np.ndarray | None]:
    """Re-cluster all stored complaints from cached embeddings (zero model calls)."""
    updated_complaints: list[dict[str, Any]] = []
    clusters: list[dict[str, Any]] = []
    cluster_centroids: np.ndarray | None = None

    for idx, raw in enumerate(all_complaints):
        vec = all_embeddings[idx]
        record = ComplaintRecord(**raw)
        _, cluster_centroids, _ = assign_complaint_to_cluster(
            complaint_vec=vec,
            complaint=record,
            clusters=clusters,
            cluster_centroids=cluster_centroids,
            all_complaints=updated_complaints,
            all_embeddings=all_embeddings[: idx + 1],
            threshold=threshold,
            match_scope=match_scope,
        )
        updated_complaints.append(record.model_dump())

    return updated_complaints, clusters, cluster_centroids


def build_cluster_summaries(
    clusters: list[dict[str, Any]],
    complaints: list[dict[str, Any]],
) -> list[ClusterSummary]:
    """Hydrate cluster dicts with nested ComplaintRecord objects and sort by priority + impact."""
    priority_rank = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    complaint_map = {c["id"]: ComplaintRecord(**c) for c in complaints}

    hydrated: list[ClusterSummary] = []
    for clu in clusters:
        members = [complaint_map[cid] for cid in clu["complaint_ids"] if cid in complaint_map]
        summary = ClusterSummary(
            cluster_id=clu["cluster_id"],
            canonical_title=clu["canonical_title"],
            department_id=clu["department_id"],
            department_name=clu["department_name"],
            priority=clu["priority"],
            citizens_affected=clu["citizens_affected"],
            languages_present=clu["languages_present"],
            wards_affected=clu["wards_affected"],
            avg_similarity=clu["avg_similarity"],
            complaint_ids=clu["complaint_ids"],
            complaints=members,
            created_at=clu["created_at"],
            updated_at=clu["updated_at"],
            status=clu.get("status", "open"),
        )
        hydrated.append(summary)

    hydrated.sort(
        key=lambda c: (priority_rank.get(c.priority, 9), -c.citizens_affected, c.updated_at),
    )
    return hydrated


def semantic_search(
    query: str,
    embeddings: np.ndarray,
    complaints: list[dict[str, Any]],
    clusters: list[dict[str, Any]],
    top_k: int = 10,
    department_id: str | None = None,
    language: str | None = None,
    min_score: float | None = None,
) -> tuple[str, list[SearchResultItem]]:
    """Run cross-lingual semantic search by embedding the officer query via embedder.py."""
    detected_lang = detect_language(query, declared="auto")
    query_vec = embedder.embed_query(query, purpose="officer_search")

    if len(complaints) == 0 or embeddings.size == 0:
        return detected_lang, []

    sims = embeddings @ query_vec
    cluster_map = {c["cluster_id"]: c for c in clusters}
    threshold = min_score if min_score is not None else settings.search_min_score

    hits: list[SearchResultItem] = []
    for idx in np.argsort(-sims):
        score = float(sims[idx])
        if score < threshold:
            break
        raw = complaints[int(idx)]
        if department_id and raw["department_id"] != department_id:
            continue
        if language and raw["detected_language"] != language:
            continue

        clu = cluster_map.get(raw["cluster_id"], {})
        hits.append(
            SearchResultItem(
                complaint=ComplaintRecord(**raw),
                similarity=round(score, 4),
                cluster_citizens_affected=int(clu.get("citizens_affected", 1)),
                cluster_priority=clu.get("priority", "Low"),
            )
        )
        if len(hits) >= top_k:
            break

    return detected_lang, hits


def compute_pca_2d(
    embeddings: np.ndarray,
    complaints: list[dict[str, Any]],
    clusters: list[dict[str, Any]],
    centroids: np.ndarray,
    departments: list[dict[str, Any]],
) -> EmbeddingMapResponse:
    """Project complaint embeddings and department centroids using sklearn.decomposition.PCA(n_components=2)."""
    if len(complaints) == 0 or embeddings.size == 0:
        return EmbeddingMapResponse(
            points=[],
            department_centroids_2d=[],
            explained_variance_ratio=[0.0, 0.0],
            total_points=0,
        )

    X = embeddings.astype(np.float64)
    if X.shape[0] < 2:
        coords_2d = np.zeros((X.shape[0], 2), dtype=np.float64)
        cent_2d = np.zeros((centroids.shape[0], 2), dtype=np.float64)
        var_ratio = [1.0, 0.0]
    else:
        pca = PCA(n_components=2)
        coords_2d = pca.fit_transform(X)
        cent_2d = pca.transform(centroids.astype(np.float64))
        var_ratio = [round(float(v), 4) for v in pca.explained_variance_ratio_.tolist()]

    cluster_map = {c["cluster_id"]: c for c in clusters}
    points: list[EmbeddingPoint2D] = []
    for idx, raw in enumerate(complaints):
        clu = cluster_map.get(raw["cluster_id"], {})
        points.append(
            EmbeddingPoint2D(
                id=raw["id"],
                text=raw["text"],
                language=raw["detected_language"],
                department_id=raw["department_id"],
                department_name=raw["department_name"],
                cluster_id=raw["cluster_id"],
                ward=raw["ward"],
                citizens_affected=int(clu.get("citizens_affected", 1)),
                x=round(float(coords_2d[idx, 0]), 4),
                y=round(float(coords_2d[idx, 1]), 4),
            )
        )

    dept_points: list[DepartmentCentroid2D] = []
    for d_idx, dept in enumerate(departments):
        dept_points.append(
            DepartmentCentroid2D(
                department_id=dept["id"],
                department_name=dept["name"],
                short_name=dept["short_name"],
                color=dept["color"],
                x=round(float(cent_2d[d_idx, 0]), 4),
                y=round(float(cent_2d[d_idx, 1]), 4),
            )
        )

    return EmbeddingMapResponse(
        points=points,
        department_centroids_2d=dept_points,
        explained_variance_ratio=var_ratio,
        total_points=len(points),
    )


def rank_nearby_clusters(
    vec: np.ndarray,
    clusters: list[dict[str, Any]],
    cluster_centroids: np.ndarray | None,
    threshold: float,
    match_scope: MatchScope = "global",
    ward: str = "",
    top_n: int = 3,
    exclude_cluster_id: str | None = None,
) -> list[NearbyCluster]:
    """Rank existing clusters by cosine similarity to `vec` (pure math, zero model calls).

    `would_merge` mirrors the exact rule used by `assign_complaint_to_cluster`.
    """
    if cluster_centroids is None or len(clusters) == 0 or cluster_centroids.size == 0:
        return []

    sims = cluster_centroids @ vec
    ward_norm = ward.strip().lower()
    out: list[NearbyCluster] = []
    for idx in np.argsort(-sims):
        clu = clusters[int(idx)]
        if exclude_cluster_id and clu["cluster_id"] == exclude_cluster_id:
            continue
        in_scope = True
        if match_scope == "ward":
            in_scope = ward_norm in {w.strip().lower() for w in clu.get("wards_affected", [])}
        sim = float(sims[int(idx)])
        out.append(
            NearbyCluster(
                cluster_id=clu["cluster_id"],
                canonical_title=clu["canonical_title"],
                department_name=clu["department_name"],
                priority=clu["priority"],
                citizens_affected=int(clu["citizens_affected"]),
                languages_present=list(clu["languages_present"]),
                similarity=round(sim, 4),
                would_merge=bool(in_scope and sim >= threshold),
            )
        )
        if len(out) >= top_n:
            break
    return out


def apply_department_feedback(
    centroids: np.ndarray,
    dept_index: int,
    complaint_vec: np.ndarray,
    prior_weight: int,
) -> tuple[np.ndarray, float]:
    """Online centroid update from an officer correction (no model call).

    new = normalize(old * w + v) where `w` is the number of vectors already folded into the
    centroid (prototypes + earlier corrections). Returns (new_centroids, cosine(old, new)).
    """
    updated = centroids.copy()
    old = centroids[dept_index]
    new = l2_normalize_vector(old * float(max(prior_weight, 1)) + complaint_vec)
    updated[dept_index] = new
    return updated, float(old @ new)
