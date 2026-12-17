"""FastAPI entrypoint & REST API for Awaaz."""

from __future__ import annotations

import logging
import threading
import uuid
from contextlib import asynccontextmanager
from typing import Any

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware

import accounts
from config import settings
from embedder import embedder
from engine import (
    apply_department_feedback,
    assign_complaint_to_cluster,
    build_cluster_summaries,
    build_department_centroids,
    compute_pca_2d,
    detect_language,
    normalize_ward,
    rank_nearby_clusters,
    recluster_all_complaints,
    route_embedding,
    semantic_search,
    utc_now_iso,
)
from insights import clusters_to_csv, compute_insights, similar_complaints
from models import (
    AuthResponse,
    AuthUser,
    DeleteAccountRequest,
    HistoryItem,
    HistoryResponse,
    HistorySummary,
    LoginRequest,
    RegisterRequest,
    BulkRequest,
    BulkResponse,
    ClusterStatusUpdate,
    ClusterSummary,
    ComplaintCreate,
    ComplaintRecord,
    CorrectionResponse,
    DashboardStatsResponse,
    DemoOfficerResponse,
    DepartmentCorrection,
    EmbeddingMapResponse,
    InsightsResponse,
    ModelCallStatsResponse,
    PublicDepartment,
    PublicIssue,
    PublicPreviewResponse,
    PublicStatsResponse,
    PublicSubmitResponse,
    SupportRequest,
    TrackResponse,
    PreviewRequest,
    ReclusterRequest,
    ReclusterResponse,
    RelatedClustersResponse,
    ReviewQueueResponse,
    SearchRequest,
    SearchResponse,
    SimilarComplaintsResponse,
)
from security import client_id, limiter, redact, require_officer
from seed_data import DEPARTMENTS, SEED_COMPLAINTS
from storage import storage


logger = logging.getLogger("awaaz")
OFFICER = [Depends(require_officer)]

# Serialises every read-modify-write of the JSON/NPY store (FastAPI runs sync routes in a threadpool).
_write_lock = threading.RLock()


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

    if not settings.seed_demo_data:
        # Production start: departments + routing centroids only, no fabricated complaints.
        storage.save_complaints([])
        storage.save_clusters([])
        storage.save_embeddings(np.zeros((0, centroids.shape[1]), dtype=np.float32))
        return {"seeded": False, "complaints": 0, "clusters": 0}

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
            ward=normalize_ward(item.get("ward", "Ward 1")),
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


def cleanup_stored_wards() -> None:
    """Normalize any legacy or unformatted ward strings in persisted complaints and clusters."""
    with _write_lock:
        complaints = storage.load_complaints()
        clusters = storage.load_clusters()
        changed = False
        by_id: dict[str, str] = {}
        for comp in complaints:
            norm = normalize_ward(comp.get("ward"))
            if comp.get("ward") != norm:
                comp["ward"] = norm
                changed = True
            by_id[comp["id"]] = norm
        for clu in clusters:
            new_wards = sorted({by_id[cid] for cid in clu.get("complaint_ids", []) if cid in by_id} or {normalize_ward(w) for w in clu.get("wards_affected", [])})
            if clu.get("wards_affected") != new_wards:
                clu["wards_affected"] = new_wards
                changed = True
        if changed:
            storage.save_complaints(complaints)
            storage.save_clusters(clusters)


def _persist_model_calls(entries: list[Any]) -> None:
    storage.save_model_calls([e.model_dump() for e in entries])


@asynccontextmanager
async def lifespan(_app: FastAPI):
    persisted_calls = storage.load_model_calls()
    embedder.register_persistence_hook(
        existing_calls=persisted_calls,
        on_update=_persist_model_calls,
    )
    initialize_or_seed(force_reset=False)
    cleanup_stored_wards()
    yield


app = FastAPI(
    title="Awaaz API",
    description="Multilingual municipal grievance deduplication, routing & search powered solely by BharatGen Param 2 Embedding.",
    version=settings.app_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.allowed_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "X-Officer-Key", "Authorization"],
)


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    return {"status": "ok", "app": settings.app_name, "version": settings.app_version}


@app.get("/api/officer/session", dependencies=OFFICER)
def officer_session() -> dict[str, bool]:
    """Lets the officer console validate a key; any officer route would do, this is the cheapest."""
    return {"ok": True}


@app.post("/api/officer/demo-login", response_model=DemoOfficerResponse)
def officer_demo_login(request: Request) -> DemoOfficerResponse:
    """One-click demo officer credentials when explicitly enabled for hackathon/demo deployments."""
    limiter.check("login", client_id(request), settings.login_limit_per_10min, 600)
    if not settings.officer_api_key:
        raise HTTPException(status_code=503, detail="officer_access_not_configured")
    if not settings.demo_officer_login:
        raise HTTPException(status_code=403, detail="demo_officer_login_disabled")
    return DemoOfficerResponse(officer_key=settings.officer_api_key)


def _embed_or_503(texts: list[str], purpose: str) -> np.ndarray:
    """Embed via the single logged boundary; surface a friendly, retryable error instead of a 500."""
    try:
        return embedder.embed_texts(texts, purpose=purpose)
    except Exception:  # noqa: BLE001 - any upstream failure must not leak internals to citizens
        logger.exception("embedding failed (purpose=%s)", purpose)
        raise HTTPException(status_code=503, detail="service_busy") from None


@app.get("/api/stats", response_model=DashboardStatsResponse, dependencies=OFFICER)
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


@app.get("/api/departments", response_model=list[PublicDepartment])
def list_departments() -> list[PublicDepartment]:
    return [PublicDepartment(**{k: d[k] for k in PublicDepartment.model_fields}) for d in storage.load_departments()]


@app.get("/api/complaints", response_model=list[ComplaintRecord], dependencies=OFFICER)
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


def _ingest(
    items: list[Any],
    vecs: np.ndarray,
    match_scope: str,
    threshold: float,
    user_id: str = "",
) -> list[tuple[ComplaintRecord, dict[str, Any], bool]]:
    """Route + deduplicate already-embedded items into the store (atomic, zero model calls)."""
    with _write_lock:
        departments = storage.load_departments()
        centroids = storage.load_centroids()
        complaints = storage.load_complaints()
        clusters = storage.load_clusters()
        embeddings = storage.load_embeddings()
        cluster_centroids = storage.load_cluster_centroids()

        if centroids is None or not departments:
            raise HTTPException(status_code=500, detail="Department centroids are not initialized")

        base = len(complaints)
        if embeddings is None or embeddings.size == 0:
            embeddings = np.zeros((0, vecs.shape[1]), dtype=np.float32)
        stacked = np.vstack([embeddings[:base], vecs]).astype(np.float32)

        results: list[tuple[ComplaintRecord, dict[str, Any], bool]] = []
        for i, item in enumerate(items):
            vec = vecs[i]
            dept_id, dept_name, conf, needs_review, dept_scores, runner_ups = route_embedding(
                vec, centroids, departments
            )
            record = ComplaintRecord(
                id=f"CMP-{uuid.uuid4().hex[:6].upper()}",
                text=item.text.strip(),
                language=item.language,
                detected_language=detect_language(item.text, declared=item.language),
                citizen_name=item.citizen_name.strip() or "Anonymous Citizen",
                ward=normalize_ward(item.ward),
                channel=item.channel.strip() or "web",
                created_at=utc_now_iso(),
                department_id=dept_id,
                department_name=dept_name,
                routing_confidence=conf,
                needs_review=needs_review,
                department_scores=dept_scores,
                runner_up_departments=runner_ups,
                cluster_id="PENDING",
                status="open",
                user_id=user_id,
            )
            cluster, cluster_centroids, merged = assign_complaint_to_cluster(
                complaint_vec=vec,
                complaint=record,
                clusters=clusters,
                cluster_centroids=cluster_centroids,
                all_complaints=complaints,
                all_embeddings=stacked[: base + i + 1],
                threshold=threshold,
                match_scope=match_scope,  # type: ignore[arg-type]
            )
            complaints.append(record.model_dump())
            results.append((record, cluster, merged))

        storage.save_complaints(complaints)
        storage.save_clusters(clusters)
        storage.save_embeddings(stacked)
        storage.save_cluster_centroids(cluster_centroids)

        return [(r, build_cluster_summaries([c], complaints)[0], m) for r, c, m in results]  # type: ignore[misc]


def _public_issue(clu: dict[str, Any]) -> PublicIssue:
    return PublicIssue(
        issue_id=clu["cluster_id"],
        title=redact(clu["canonical_title"]),
        department_id=clu["department_id"],
        department_name=clu["department_name"],
        status=clu.get("status", "open"),
        people_affected=int(clu["citizens_affected"]),
        wards=list(clu["wards_affected"]),
        updated_at=clu["updated_at"],
    )


def _public_submit(record: ComplaintRecord, cluster: ClusterSummary, merged: bool) -> PublicSubmitResponse:
    return PublicSubmitResponse(
        complaint_id=record.id,
        department_id=record.department_id,
        department_name=record.department_name,
        detected_language=record.detected_language,
        already_reported=merged,
        people_affected=cluster.citizens_affected,
        issue_id=cluster.cluster_id,
        issue_title=redact(cluster.canonical_title),
        status=cluster.status,
        routing_confidence=round(record.routing_confidence, 4),
    )


# ------------------------------------------------------------------ citizen accounts


def _bearer(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    return None


def optional_user(authorization: str | None = Header(default=None)) -> dict[str, Any] | None:
    """The signed-in citizen, or None. A stale token simply means anonymous."""
    return accounts.user_for_token(storage, _bearer(authorization))


def require_user(user: dict[str, Any] | None = Depends(optional_user)) -> dict[str, Any]:
    if not user:
        raise HTTPException(status_code=401, detail="login_required")
    return user


def _auth_response(user: dict[str, Any]) -> AuthResponse:
    token = accounts.issue_session(storage, user["id"], settings.session_days)
    return AuthResponse(token=token, user=AuthUser(id=user["id"], name=user["name"], email=user["email"]))


@app.post("/api/auth/register", response_model=AuthResponse)
def register(payload: RegisterRequest, request: Request) -> AuthResponse:
    limiter.check("register", client_id(request), settings.register_limit_per_hour, 3600)
    name = " ".join(payload.name.split())
    if not name:
        raise HTTPException(status_code=400, detail="invalid_name")
    if not accounts.valid_email(accounts.normalize_email(payload.email)):
        raise HTTPException(status_code=400, detail="invalid_email")
    if not accounts.valid_password(payload.password):
        raise HTTPException(status_code=400, detail="weak_password")
    with _write_lock:
        if accounts.find_user_by_email(storage, payload.email):
            raise HTTPException(status_code=409, detail="email_taken")
        user = accounts.create_user(storage, name, payload.email, payload.password)
        return _auth_response(user)


@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, request: Request) -> AuthResponse:
    email = accounts.normalize_email(payload.email)
    limiter.check("login", client_id(request), settings.login_limit_per_10min, 600)
    limiter.check("login-email", email, settings.login_limit_per_10min, 900)  # slows guessing across many IPs
    user = accounts.find_user_by_email(storage, email)
    ok = accounts.verify_password(payload.password, user["password_hash"] if user else accounts.DUMMY_HASH)
    if not user or not ok:
        raise HTTPException(status_code=401, detail="invalid_credentials")
    with _write_lock:
        return _auth_response(user)


@app.post("/api/auth/logout", status_code=204)
def logout(authorization: str | None = Header(default=None), user: dict[str, Any] = Depends(require_user)) -> Response:
    with _write_lock:
        accounts.revoke_token(storage, _bearer(authorization) or "")
    return Response(status_code=204)


@app.get("/api/auth/me", response_model=AuthUser)
def me(user: dict[str, Any] = Depends(require_user)) -> AuthUser:
    return AuthUser(id=user["id"], name=user["name"], email=user["email"])


@app.post("/api/auth/delete-account", status_code=204)
def delete_my_account(payload: DeleteAccountRequest, request: Request, user: dict[str, Any] = Depends(require_user)) -> Response:
    """Erase the login. The citizen's reports stay as anonymous records so merged issues remain intact."""
    limiter.check("login", client_id(request), settings.login_limit_per_10min, 600)
    if not accounts.verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="invalid_credentials")
    with _write_lock:
        accounts.delete_account(storage, user["id"])
    return Response(status_code=204)


@app.get("/api/me/complaints", response_model=HistoryResponse)
def my_complaints(
    request: Request,
    status: str | None = Query(default=None, pattern="^(open|in_progress|resolved)$"),
    q: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    user: dict[str, Any] = Depends(require_user),
) -> HistoryResponse:
    """The signed-in citizen's own reports, newest first, with live status. Never includes anyone else's data."""
    limiter.check("read", client_id(request), settings.read_limit_per_10min, 600)
    clusters = {c["cluster_id"]: c for c in storage.load_clusters()}
    mine = [c for c in storage.load_complaints() if c.get("user_id") == user["id"]]
    mine.sort(key=lambda c: c["created_at"], reverse=True)

    def view(c: dict[str, Any]) -> HistoryItem | None:
        clu = clusters.get(c["cluster_id"])
        if not clu:
            return None
        return HistoryItem(
            complaint_id=c["id"],
            text=c["text"],
            detected_language=c["detected_language"],
            ward=c["ward"],
            department_id=clu["department_id"],
            department_name=clu["department_name"],
            status=clu.get("status", "open"),
            submitted_at=c["created_at"],
            updated_at=clu["updated_at"],
            issue_id=clu["cluster_id"],
            issue_title=redact(clu["canonical_title"]),
            people_affected=int(clu["citizens_affected"]),
            joined_existing=bool(c.get("is_duplicate")) or c.get("channel") == "support",
            kind="support" if c.get("channel") == "support" else "report",
        )

    items = [i for i in (view(c) for c in mine) if i]
    summary = HistorySummary(
        total=len(items),
        open=sum(i.status == "open" for i in items),
        in_progress=sum(i.status == "in_progress" for i in items),
        resolved=sum(i.status == "resolved" for i in items),
    )
    needle = (q or "").strip().lower()
    if status:
        items = [i for i in items if i.status == status]
    if needle:
        items = [i for i in items if needle in f"{i.text} {i.complaint_id} {i.ward} {i.department_name}".lower()]
    return HistoryResponse(summary=summary, matched=len(items), items=items[offset : offset + limit])


@app.post("/api/complaints", response_model=PublicSubmitResponse)
def submit_complaint(
    payload: ComplaintCreate, request: Request, user: dict[str, Any] | None = Depends(optional_user)
) -> PublicSubmitResponse:
    """Citizen intake. Matching strictness is server policy: clients cannot tune it.

    Works with or without an account; a signed-in citizen's report is saved to their history.
    """
    limiter.check("submit", client_id(request), settings.submit_limit_per_hour, 3600)
    if user and payload.citizen_name.strip() in ("", "Anonymous Citizen"):
        payload.citizen_name = user["name"]
    vec = _embed_or_503([payload.text], "submit_citizen_complaint")
    ((record, hydrated, merged),) = _ingest([payload], vec, "global", settings.dedup_threshold, user["id"] if user else "")
    return _public_submit(record, hydrated, merged)  # type: ignore[arg-type]


@app.post("/api/complaints/preview", response_model=PublicPreviewResponse)
def preview_complaint(payload: PreviewRequest, request: Request) -> PublicPreviewResponse:
    """'Is this already reported?' Persists nothing; only exposes issues the complaint would join."""
    limiter.check("preview", client_id(request), settings.preview_limit_per_10min, 600)
    departments = storage.load_departments()
    centroids = storage.load_centroids()
    if centroids is None or not departments:
        raise HTTPException(status_code=503, detail="service_busy")

    vec = _embed_or_503([payload.text], "preview_duplicate_check")[0]
    _id, dept_name, *_rest = route_embedding(vec, centroids, departments)
    clusters = storage.load_clusters()
    nearby = rank_nearby_clusters(
        vec, clusters, storage.load_cluster_centroids(),
        threshold=settings.dedup_threshold, match_scope="global", ward=normalize_ward(payload.ward), top_n=3,
    )
    by_id = {c["cluster_id"]: c for c in clusters}
    similar = [_public_issue(by_id[n.cluster_id]) for n in nearby if n.would_merge]
    return PublicPreviewResponse(department_name=dept_name, already_reported=bool(similar), similar_issues=similar)


@app.get("/api/track/{complaint_id}", response_model=TrackResponse)
def track_complaint(complaint_id: str, request: Request) -> TrackResponse:
    limiter.check("read", client_id(request), settings.read_limit_per_10min, 600)
    wanted = complaint_id.strip().upper()
    comp = next((c for c in storage.load_complaints() if c["id"] == wanted), None)
    clu = comp and next((c for c in storage.load_clusters() if c["cluster_id"] == comp["cluster_id"]), None)
    if not comp or not clu:
        raise HTTPException(status_code=404, detail="not_found")
    return TrackResponse(
        complaint_id=comp["id"],
        status=clu.get("status", "open"),
        department_id=clu["department_id"],
        department_name=clu["department_name"],
        submitted_at=comp["created_at"],
        updated_at=clu["updated_at"],
        people_affected=int(clu["citizens_affected"]),
        issue_id=clu["cluster_id"],
        issue_title=redact(clu["canonical_title"]),
    )


@app.get("/api/public/stats", response_model=PublicStatsResponse)
def public_stats(request: Request) -> PublicStatsResponse:
    """Aggregate report/issue counts only (zero PII) for the landing page proof strip."""
    limiter.check("read", client_id(request), settings.read_limit_per_10min, 600)
    complaints = storage.load_complaints()
    clusters = storage.load_clusters()
    return PublicStatsResponse(
        total_complaints=len(complaints),
        total_clusters=len(clusters),
        duplicates_avoided=max(0, len(complaints) - len(clusters)),
    )


@app.get("/api/public/issues", response_model=list[PublicIssue])
def public_issues(
    request: Request,
    ward: str | None = Query(default=None, max_length=60),
    department_id: str | None = Query(default=None, max_length=60),
    limit: int = Query(default=30, ge=1, le=100),
) -> list[PublicIssue]:
    """What is reported around you: redacted titles and counts only; never names or full texts."""
    limiter.check("read", client_id(request), settings.read_limit_per_10min, 600)
    ward_n = normalize_ward(ward).lower() if (ward or "").strip() else ""
    rows = [
        c
        for c in storage.load_clusters()
        if (not department_id or c["department_id"] == department_id)
        and (not ward_n or ward_n in {w.strip().lower() for w in c["wards_affected"]})
    ]
    rows.sort(key=lambda c: (c.get("status") == "resolved", -c["citizens_affected"], c["updated_at"]))
    return [_public_issue(c) for c in rows[:limit]]


@app.get("/api/public/wards", response_model=list[str])
def public_wards(request: Request) -> list[str]:
    limiter.check("read", client_id(request), settings.read_limit_per_10min, 600)
    return sorted({c["ward"] for c in storage.load_complaints() if c.get("ward")})


@app.post("/api/issues/{issue_id}/support", response_model=PublicSubmitResponse)
def support_issue(
    issue_id: str, payload: SupportRequest, request: Request, user: dict[str, Any] | None = Depends(optional_user)
) -> PublicSubmitResponse:
    """'I'm affected too': adds one more report to an existing issue with ZERO model calls.

    The new report reuses the stored text and vector of the issue's first report (never generated text).
    Supporting a resolved issue reopens it: the problem evidently persists.
    """
    ip = client_id(request)
    limiter.check("support", ip, 30, 3600)
    limiter.check(f"support:{issue_id}", ip, 1, 86400)
    with _write_lock:
        clusters = storage.load_clusters()
        complaints = storage.load_complaints()
        embeddings = storage.load_embeddings()
        cluster_centroids = storage.load_cluster_centroids()
        c_idx = next((i for i, c in enumerate(clusters) if c["cluster_id"] == issue_id), None)
        if c_idx is None or embeddings is None or cluster_centroids is None:
            raise HTTPException(status_code=404, detail="not_found")
        target = clusters[c_idx]
        pos = {c["id"]: i for i, c in enumerate(complaints)}
        src_id = next((m for m in target["complaint_ids"] if m in pos and pos[m] < embeddings.shape[0]), None)
        if src_id is None:
            raise HTTPException(status_code=404, detail="not_found")
        src = complaints[pos[src_id]]
        vec = embeddings[pos[src_id]]

        reopened = target.get("status") == "resolved"
        record = ComplaintRecord(
            id=f"CMP-{uuid.uuid4().hex[:6].upper()}",
            text=src["text"],
            language=src["language"],
            detected_language=src["detected_language"],
            citizen_name=(user["name"] if user and payload.citizen_name.strip() in ("", "Anonymous Citizen") else payload.citizen_name.strip()) or "Anonymous Citizen",
            ward=normalize_ward(payload.ward) if payload.ward.strip() else normalize_ward(src["ward"]),
            channel="support",
            user_id=user["id"] if user else "",
            created_at=utc_now_iso(),
            department_id=src["department_id"],
            department_name=src["department_name"],
            routing_confidence=src["routing_confidence"],
            department_scores=[],
            runner_up_departments=[],
            cluster_id="PENDING",
            status="open" if reopened else target.get("status", "open"),
        )
        stacked = np.vstack([embeddings[: len(complaints)], vec.reshape(1, -1)]).astype(np.float32)
        _, new_cc, _ = assign_complaint_to_cluster(
            complaint_vec=vec,
            complaint=record,
            clusters=[target],
            cluster_centroids=cluster_centroids[c_idx : c_idx + 1].copy(),
            all_complaints=complaints,
            all_embeddings=stacked,
            threshold=-1.0,
            match_scope="global",
        )
        cluster_centroids[c_idx] = new_cc[0]
        complaints.append(record.model_dump())
        if reopened:
            target["status"] = "open"
            members = set(target["complaint_ids"])
            for item in complaints:
                if item["id"] in members:
                    item["status"] = "open"
        storage.save_complaints(complaints)
        storage.save_clusters(clusters)
        storage.save_embeddings(stacked)
        storage.save_cluster_centroids(cluster_centroids)
        summary = build_cluster_summaries([target], complaints)[0]
    return _public_submit(record, summary, True)


@app.post("/api/complaints/bulk", response_model=BulkResponse, dependencies=OFFICER)
def bulk_import(payload: BulkRequest) -> BulkResponse:
    """Import many tickets with ONE batched Param 2 call, then route + dedup each."""
    threshold_used = (
        payload.dedup_threshold if payload.dedup_threshold is not None else settings.dedup_threshold
    )
    before = len(embedder.get_calls())
    vecs = _embed_or_503([i.text for i in payload.items], "bulk_import_complaints")
    call = embedder.get_latest_call()
    embed_calls = len(embedder.get_calls()) - before
    outcomes = _ingest(payload.items, vecs, payload.match_scope, threshold_used)
    return BulkResponse(
        imported=len(outcomes),
        merged=sum(1 for _, _, m in outcomes if m),
        new_clusters=sum(1 for _, _, m in outcomes if not m),
        clusters_touched=len({c.cluster_id for _, c, _ in outcomes}),  # type: ignore[attr-defined]
        needs_review=sum(1 for r, _, _ in outcomes if r.needs_review),
        embed_calls=embed_calls,
        model_call=call,
    )


@app.get("/api/complaints/{complaint_id}/similar", response_model=SimilarComplaintsResponse, dependencies=OFFICER)
def get_similar_complaints(complaint_id: str, top_k: int = Query(default=5, ge=1, le=25)) -> SimilarComplaintsResponse:
    """More-like-this from cached vectors (zero model calls)."""
    hits = similar_complaints(
        complaint_id,
        storage.load_embeddings(),  # type: ignore[arg-type]
        storage.load_complaints(),
        storage.load_clusters(),
        top_k=top_k,
    )
    if hits is None:
        raise HTTPException(status_code=404, detail=f"Complaint {complaint_id} not found")
    return SimilarComplaintsResponse(complaint_id=complaint_id, results=hits)


@app.post("/api/complaints/{complaint_id}/department", response_model=CorrectionResponse, dependencies=OFFICER)
def correct_department(complaint_id: str, payload: DepartmentCorrection) -> CorrectionResponse:
    """Officer override. Teaches the chosen department centroid (online mean) with zero model calls."""
    with _write_lock:
        departments = storage.load_departments()
        centroids = storage.load_centroids()
        complaints = storage.load_complaints()
        clusters = storage.load_clusters()
        embeddings = storage.load_embeddings()

        c_idx = next((i for i, c in enumerate(complaints) if c["id"] == complaint_id), None)
        if c_idx is None or embeddings is None or centroids is None or c_idx >= embeddings.shape[0]:
            raise HTTPException(status_code=404, detail=f"Complaint {complaint_id} not found")
        d_idx = next((i for i, d in enumerate(departments) if d["id"] == payload.department_id), None)
        if d_idx is None:
            raise HTTPException(status_code=404, detail=f"Department {payload.department_id} not found")

        record = complaints[c_idx]
        prev_id, prev_name = record["department_id"], record["department_name"]
        dept = departments[d_idx]
        vec = embeddings[c_idx]

        new_centroids, shift = apply_department_feedback(
            centroids, d_idx, vec, prior_weight=len(dept["prototypes"]) + int(dept.get("feedback_count", 0))
        )
        dept["feedback_count"] = int(dept.get("feedback_count", 0)) + 1

        top_id, _n, _c, _r, ranked, _ru = route_embedding(vec, new_centroids, departments)
        chosen_score = next(s.score for s in ranked if s.department_id == dept["id"])
        record.update(
            department_id=dept["id"],
            department_name=dept["name"],
            routing_confidence=chosen_score,
            needs_review=False,
            officer_verified=True,
            department_scores=[s.model_dump() for s in ranked],
            runner_up_departments=[s.model_dump() for s in ranked if s.department_id != dept["id"]][:2],
        )

        cluster = next(c for c in clusters if c["cluster_id"] == record["cluster_id"])
        member_depts = [m for m in complaints if m["id"] in set(cluster["complaint_ids"])]
        tally: dict[str, int] = {}
        for m in member_depts:
            tally[m["department_id"]] = tally.get(m["department_id"], 0) + 1
        winner = max(tally, key=lambda k: (tally[k], k == cluster["department_id"]))
        cluster["department_id"] = winner
        cluster["department_name"] = next(m["department_name"] for m in member_depts if m["department_id"] == winner)

        storage.save_departments(departments)
        storage.save_centroids(new_centroids)
        storage.save_complaints(complaints)
        storage.save_clusters(clusters)

        return CorrectionResponse(
            complaint=ComplaintRecord(**record),
            previous_department_id=prev_id,
            previous_department_name=prev_name,
            centroid_shift=round(shift, 6),
            would_now_route_correctly=(top_id == dept["id"]),
            feedback_count=dept["feedback_count"],
            cluster_department_name=cluster["department_name"],
        )


@app.get("/api/review-queue", response_model=ReviewQueueResponse, dependencies=OFFICER)
def review_queue(limit: int = Query(default=50, ge=1, le=200)) -> ReviewQueueResponse:
    """Low-confidence routings awaiting an officer's confirmation (lowest confidence first)."""
    pending = sorted(
        (c for c in storage.load_complaints() if c.get("needs_review") and not c.get("officer_verified")),
        key=lambda c: c["routing_confidence"],
    )
    return ReviewQueueResponse(
        threshold=settings.routing_confidence_threshold,
        margin_threshold=settings.routing_margin_threshold,
        total=len(pending),
        items=[ComplaintRecord(**c) for c in pending[:limit]],
    )


@app.get("/api/insights", response_model=InsightsResponse, dependencies=OFFICER)
def get_insights() -> InsightsResponse:
    return compute_insights(
        complaints=storage.load_complaints(),
        clusters=storage.load_clusters(),
        embeddings=storage.load_embeddings(),
        departments=storage.load_departments(),
        threshold=settings.dedup_threshold,
    )


@app.get("/api/export/clusters.csv", dependencies=OFFICER)
def export_clusters_csv(
    department_id: str | None = Query(default=None),
    priority: str | None = Query(default=None),
    status: str | None = Query(default=None),
) -> Response:
    rows = [
        c
        for c in storage.load_clusters()
        if (not department_id or c["department_id"] == department_id)
        and (not priority or c["priority"] == priority)
        and (not status or c.get("status", "open") == status)
    ]
    return Response(
        content=clusters_to_csv(rows),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="awaaz-work-orders.csv"'},
    )


@app.get("/api/clusters", response_model=list[ClusterSummary], dependencies=OFFICER)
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


@app.get("/api/clusters/{cluster_id}/related", response_model=RelatedClustersResponse, dependencies=OFFICER)
def related_clusters(cluster_id: str, top_n: int = Query(default=5, ge=1, le=20)) -> RelatedClustersResponse:
    """Closest other issue clusters by centroid cosine (zero model calls) for merge review."""
    clusters = storage.load_clusters()
    centroids = storage.load_cluster_centroids()
    idx = next((i for i, c in enumerate(clusters) if c["cluster_id"] == cluster_id), None)
    if idx is None or centroids is None or idx >= centroids.shape[0]:
        raise HTTPException(status_code=404, detail=f"Cluster {cluster_id} not found")
    return RelatedClustersResponse(
        cluster_id=cluster_id,
        related=rank_nearby_clusters(
            centroids[idx], clusters, centroids, threshold=settings.dedup_threshold,
            top_n=top_n, exclude_cluster_id=cluster_id,
        ),
    )


@app.post("/api/clusters/recluster", response_model=ReclusterResponse, dependencies=OFFICER)
def recluster_clusters(payload: ReclusterRequest) -> ReclusterResponse:
    """Re-cluster all existing complaints from cached embeddings using the UI slider threshold."""
    with _write_lock:
        return _recluster(payload)


def _recluster(payload: ReclusterRequest) -> ReclusterResponse:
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


@app.patch("/api/clusters/{cluster_id}/status", response_model=ClusterSummary, dependencies=OFFICER)
def update_cluster_status(cluster_id: str, payload: ClusterStatusUpdate) -> ClusterSummary:
    with _write_lock:
        return _update_cluster_status(cluster_id, payload)


def _update_cluster_status(cluster_id: str, payload: ClusterStatusUpdate) -> ClusterSummary:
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


@app.post("/api/search", response_model=SearchResponse, dependencies=OFFICER)
def search_complaints(payload: SearchRequest) -> SearchResponse:
    embeddings = storage.load_embeddings()
    complaints = storage.load_complaints()
    clusters = storage.load_clusters()

    if embeddings is None:
        embeddings = np.zeros((0, settings.demo_dimensions), dtype=np.float32)

    try:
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
    except Exception:  # noqa: BLE001 - upstream embedding failure must not leak internals
        logger.exception("search failed")
        raise HTTPException(status_code=503, detail="service_busy") from None
    return SearchResponse(
        query=payload.query,
        detected_query_language=detected_lang,
        total_matches=len(results),
        results=results,
        model_call=embedder.get_latest_call(),
    )


@app.get("/api/embeddings/2d", response_model=EmbeddingMapResponse, dependencies=OFFICER)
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


@app.get("/api/model-calls", response_model=ModelCallStatsResponse, dependencies=OFFICER)
def get_model_calls(limit: int = Query(default=100, ge=1, le=500)) -> ModelCallStatsResponse:
    return embedder.get_stats(limit=limit)


@app.post("/api/seed/reset", dependencies=OFFICER)
def reset_and_reseed() -> dict[str, Any]:
    if not settings.seed_demo_data:
        raise HTTPException(status_code=409, detail="reset_disabled_in_production")
    with _write_lock:
        result = initialize_or_seed(force_reset=True)
    return {"status": "reseeded", **result}
