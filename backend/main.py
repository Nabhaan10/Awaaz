"""FastAPI entrypoint & REST API for PolyDesk."""

from __future__ import annotations

import uuid
from contextlib import asynccontextmanager
from typing import Any

import numpy as np
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from config import settings
from embedder import embedder
from engine import (
    assign_complaint_to_cluster,
    build_cluster_summaries,
    build_department_centroids,
    compute_pca_2d,
    detect_language,
    recluster_all_complaints,
    route_embedding,
    semantic_search,
    utc_now_iso,
)
from models import (
    ClusterStatusUpdate,
    ClusterSummary,
    ComplaintCreate,
    ComplaintRecord,
    DashboardStatsResponse,
    DepartmentInfo,
    EmbeddingMapResponse,
    ModelCallStatsResponse,
    ReclusterRequest,
    ReclusterResponse,
    SearchRequest,
    SearchResponse,
    SubmitComplaintResponse,
)
from seed_data import DEPARTMENTS, SEED_COMPLAINTS
from storage import storage


def initialize_or_seed(force_reset: bool = False) -> dict[str, Any]:
    """Ensure departments, centroids, seed complaints, and clusters exist on disk."""
    if force_reset:
        storage.clear_all()
        embedder.clear_calls()

    if storage.is_initialized():
        return {
            "seeded": False,
            "complaints": len(storage.load_complaints()),
            "clusters": len(storage.load_clusters()),
        }

    departments = [dict(d) for d in DEPARTMENTS]
    centroids = build_department_centroids(departments)
    storage.save_departments(departments)
    storage.save_centroids(centroids)

    seed_texts = [item["text"] for item in SEED_COMPLAINTS]
    seed_vectors = embedder.embed_texts(seed_texts, purpose="seed_initial_complaints")

    complaints: list[dict[str, Any]] = []
    clusters: list[dict[str, Any]] = []
    cluster_centroids: np.ndarray | None = None
    stored_embeddings = np.zeros((0, seed_vectors.shape[1]), dtype=np.float32)

    for idx, item in enumerate(SEED_COMPLAINTS):
        vec = seed_vectors[idx]
        stored_embeddings = (
            vec.reshape(1, -1)
            if stored_embeddings.size == 0
            else np.vstack([stored_embeddings, vec.reshape(1, -1)]).astype(np.float32)
        )
        detected_lang = detect_language(item["text"], declared=item.get("language", "auto"))
        dept_id, dept_name, conf, needs_review, dept_scores, runner_ups = route_embedding(
            vec, centroids, departments
        )
        now = utc_now_iso()
        record = ComplaintRecord(
            id=f"CMP-{1001 + idx}",
            text=item["text"],
            language=item.get("language", detected_lang),
            detected_language=detected_lang,
            citizen_name=item.get("citizen_name", "Anonymous Citizen"),
            ward=item.get("ward", "Ward 1"),
            channel=item.get("channel", "web"),
            created_at=now,
            department_id=dept_id,
            department_name=dept_name,
            routing_confidence=conf,
            needs_review=needs_review,
            department_scores=dept_scores,
            runner_up_departments=runner_ups,
            cluster_id="PENDING",
            status="open",
        )
        _, cluster_centroids, _ = assign_complaint_to_cluster(
            complaint_vec=vec,
            complaint=record,
            clusters=clusters,
            cluster_centroids=cluster_centroids,
            all_complaints=complaints,
            all_embeddings=stored_embeddings,
            threshold=settings.dedup_threshold,
            match_scope="global",
        )
        complaints.append(record.model_dump())

    storage.save_complaints(complaints)
    storage.save_clusters(clusters)
    storage.save_embeddings(stored_embeddings)
    if cluster_centroids is not None:
        storage.save_cluster_centroids(cluster_centroids)

    return {
        "seeded": True,
        "complaints": len(complaints),
        "clusters": len(clusters),
    }


@asynccontextmanager
async def lifespan(_app: FastAPI):
    persisted_calls = storage.load_model_calls()
    embedder.register_persistence_hook(
        existing_calls=persisted_calls,
        on_update=lambda entries: storage.save_model_calls([e.model_dump() for e in entries]),
    )
    initialize_or_seed(force_reset=False)
    yield


app = FastAPI(
    title="PolyDesk API",
    description="Multilingual municipal grievance deduplication, routing & search powered solely by BharatGen Param 2 Embedding.",
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {
        "status": "ok",
        "app": settings.app_name,
        "version": settings.app_version,
        "active_mode": embedder.active_mode,
        "model_name": settings.param2_model_name,
        "dedup_threshold": settings.dedup_threshold,
        "last_api_error": embedder.get_last_api_error(),
        "complaints_count": len(storage.load_complaints()),
        "clusters_count": len(storage.load_clusters()),
    }


@app.get("/api/stats", response_model=DashboardStatsResponse)
def get_dashboard_stats() -> DashboardStatsResponse:
    complaints = storage.load_complaints()
    clusters = storage.load_clusters()
    total_complaints = len(complaints)
    total_clusters = len(clusters)
    reduction = (
        round(((total_complaints - total_clusters) / total_complaints) * 100.0, 1)
        if total_complaints > 0
        else 0.0
    )

    dept_counts: dict[str, int] = {}
    for c in complaints:
        dname = c["department_name"]
        dept_counts[dname] = dept_counts.get(dname, 0) + 1

    priority_counts: dict[str, int] = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
    for clu in clusters:
        p = clu.get("priority", "Low")
        priority_counts[p] = priority_counts.get(p, 0) + 1

    langs = sorted({c["detected_language"] for c in complaints})
    return DashboardStatsResponse(
        total_complaints=total_complaints,
        total_clusters=total_clusters,
        dedup_reduction_pct=reduction,
        dedup_threshold=settings.dedup_threshold,
        languages_active=langs,
        departments_breakdown=dept_counts,
        priority_breakdown=priority_counts,
        model_calls_count=len(embedder.get_calls()),
        active_mode=embedder.active_mode,  # type: ignore[arg-type]
        last_api_error=embedder.get_last_api_error(),
    )


@app.get("/api/departments", response_model=list[DepartmentInfo])
def list_departments() -> list[DepartmentInfo]:
    return [DepartmentInfo(**d) for d in storage.load_departments()]


@app.get("/api/complaints", response_model=list[ComplaintRecord])
def list_complaints(
    department_id: str | None = Query(default=None),
    language: str | None = Query(default=None),
) -> list[ComplaintRecord]:
    complaints = storage.load_complaints()
    return [
        ComplaintRecord(**c)
        for c in reversed(complaints)
        if (not department_id or c["department_id"] == department_id)
        and (not language or c["detected_language"] == language)
    ]


@app.post("/api/complaints", response_model=SubmitComplaintResponse)
def submit_complaint(payload: ComplaintCreate) -> SubmitComplaintResponse:
    departments = storage.load_departments()
    centroids = storage.load_centroids()
    complaints = storage.load_complaints()
    clusters = storage.load_clusters()
    embeddings = storage.load_embeddings()
    cluster_centroids = storage.load_cluster_centroids()

    if centroids is None or not departments:
        raise HTTPException(status_code=500, detail="Department centroids are not initialized")

    vec = embedder.embed_single(payload.text, purpose="submit_citizen_complaint")
    if embeddings is None or embeddings.size == 0:
        updated_embeddings = vec.reshape(1, -1).astype(np.float32)
    else:
        updated_embeddings = np.vstack([embeddings, vec.reshape(1, -1)]).astype(np.float32)

    detected_lang = detect_language(payload.text, declared=payload.language)
    dept_id, dept_name, conf, needs_review, dept_scores, runner_ups = route_embedding(
        vec, centroids, departments
    )
    threshold_used = (
        payload.dedup_threshold if payload.dedup_threshold is not None else settings.dedup_threshold
    )

    now = utc_now_iso()
    record = ComplaintRecord(
        id=f"CMP-{uuid.uuid4().hex[:6].upper()}",
        text=payload.text.strip(),
        language=payload.language,
        detected_language=detected_lang,
        citizen_name=payload.citizen_name.strip() or "Anonymous Citizen",
        ward=payload.ward.strip() or "Ward 1",
        channel=payload.channel.strip() or "web",
        created_at=now,
        department_id=dept_id,
        department_name=dept_name,
        routing_confidence=conf,
        needs_review=needs_review,
        department_scores=dept_scores,
        runner_up_departments=runner_ups,
        cluster_id="PENDING",
        status="open",
    )

    updated_cluster, updated_cluster_centroids, merged = assign_complaint_to_cluster(
        complaint_vec=vec,
        complaint=record,
        clusters=clusters,
        cluster_centroids=cluster_centroids,
        all_complaints=complaints,
        all_embeddings=updated_embeddings,
        threshold=threshold_used,
        match_scope=payload.match_scope,
    )
    complaints.append(record.model_dump())

    storage.save_complaints(complaints)
    storage.save_clusters(clusters)
    storage.save_embeddings(updated_embeddings)
    storage.save_cluster_centroids(updated_cluster_centroids)

    hydrated = build_cluster_summaries([updated_cluster], complaints)[0]
    return SubmitComplaintResponse(
        complaint=record,
        cluster=hydrated,
        merged_with_existing=merged,
        dedup_threshold_used=threshold_used,
        match_scope_used=payload.match_scope,
        model_call=embedder.get_latest_call(),
    )


@app.get("/api/clusters", response_model=list[ClusterSummary])
def list_clusters(
    department_id: str | None = Query(default=None),
    priority: str | None = Query(default=None),
) -> list[ClusterSummary]:
    clusters = storage.load_clusters()
    complaints = storage.load_complaints()
    filtered = [
        c
        for c in clusters
        if (not department_id or c["department_id"] == department_id)
        and (not priority or c["priority"] == priority)
    ]
    return build_cluster_summaries(filtered, complaints)


@app.post("/api/clusters/recluster", response_model=ReclusterResponse)
def recluster_clusters(payload: ReclusterRequest) -> ReclusterResponse:
    """Re-cluster all existing complaints from cached embeddings using the UI slider threshold."""
    complaints = storage.load_complaints()
    embeddings = storage.load_embeddings()
    if embeddings is None or len(complaints) == 0:
        return ReclusterResponse(
            threshold=payload.threshold,
            match_scope=payload.match_scope,
            total_complaints=0,
            total_clusters=0,
            dedup_reduction_pct=0.0,
            clusters=[],
        )

    updated_complaints, new_clusters, new_cluster_centroids = recluster_all_complaints(
        all_complaints=complaints,
        all_embeddings=embeddings,
        threshold=payload.threshold,
        match_scope=payload.match_scope,
    )
    storage.save_complaints(updated_complaints)
    storage.save_clusters(new_clusters)
    if new_cluster_centroids is not None:
        storage.save_cluster_centroids(new_cluster_centroids)

    summaries = build_cluster_summaries(new_clusters, updated_complaints)
    reduction = round(((len(updated_complaints) - len(summaries)) / len(updated_complaints)) * 100.0, 1)
    return ReclusterResponse(
        threshold=payload.threshold,
        match_scope=payload.match_scope,
        total_complaints=len(updated_complaints),
        total_clusters=len(summaries),
        dedup_reduction_pct=reduction,
        clusters=summaries,
    )


@app.patch("/api/clusters/{cluster_id}/status", response_model=ClusterSummary)
def update_cluster_status(cluster_id: str, payload: ClusterStatusUpdate) -> ClusterSummary:
    clusters = storage.load_clusters()
    complaints = storage.load_complaints()

    target = next((c for c in clusters if c["cluster_id"] == cluster_id), None)
    if target is None:
        raise HTTPException(status_code=404, detail=f"Cluster {cluster_id} not found")

    target["status"] = payload.status
    target["updated_at"] = utc_now_iso()
    cid_set = set(target["complaint_ids"])
    for item in complaints:
        if item["id"] in cid_set:
            item["status"] = payload.status

    storage.save_clusters(clusters)
    storage.save_complaints(complaints)
    return build_cluster_summaries([target], complaints)[0]


@app.post("/api/search", response_model=SearchResponse)
def search_complaints(payload: SearchRequest) -> SearchResponse:
    embeddings = storage.load_embeddings()
    complaints = storage.load_complaints()
    clusters = storage.load_clusters()

    if embeddings is None:
        embeddings = np.zeros((0, settings.demo_dimensions), dtype=np.float32)

    detected_lang, results = semantic_search(
        query=payload.query,
        embeddings=embeddings,
        complaints=complaints,
        clusters=clusters,
        top_k=payload.top_k,
        department_id=payload.department_id,
        language=payload.language,
        min_score=payload.min_score,
    )
    return SearchResponse(
        query=payload.query,
        detected_query_language=detected_lang,
        total_matches=len(results),
        results=results,
        model_call=embedder.get_latest_call(),
    )


@app.get("/api/embeddings/2d", response_model=EmbeddingMapResponse)
def get_embeddings_2d() -> EmbeddingMapResponse:
    embeddings = storage.load_embeddings()
    complaints = storage.load_complaints()
    clusters = storage.load_clusters()
    centroids = storage.load_centroids()
    departments = storage.load_departments()

    if embeddings is None or centroids is None:
        return EmbeddingMapResponse(
            points=[],
            department_centroids_2d=[],
            explained_variance_ratio=[0.0, 0.0],
            total_points=0,
        )

    return compute_pca_2d(
        embeddings=embeddings,
        complaints=complaints,
        clusters=clusters,
        centroids=centroids,
        departments=departments,
    )


@app.get("/api/model-calls", response_model=ModelCallStatsResponse)
def get_model_calls(limit: int = Query(default=100, ge=1, le=500)) -> ModelCallStatsResponse:
    return embedder.get_stats(limit=limit)


@app.post("/api/seed/reset")
def reset_and_reseed() -> dict[str, Any]:
    result = initialize_or_seed(force_reset=True)
    return {"status": "reseeded", **result}
