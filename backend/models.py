"""Pydantic v2 schemas for Awaaz REST API and internal state."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field

LanguageCode = Literal["en", "hi", "ml", "ta", "mr", "code-mixed", "auto"]
PriorityLevel = Literal["Critical", "High", "Medium", "Low"]
ClusterStatus = Literal["open", "in_progress", "resolved"]
MatchScope = Literal["global", "ward"]


class DepartmentInfo(BaseModel):
    """Municipal department metadata and routing prototype sentences."""

    id: str
    name: str
    short_name: str
    description: str
    color: str
    prototypes: list[str]
    feedback_count: int = 0


class DepartmentScore(BaseModel):
    """Cosine similarity score between a complaint and a department centroid."""

    department_id: str
    department_name: str
    score: float


class ComplaintCreate(BaseModel):
    """Incoming citizen grievance submission payload."""

    text: str = Field(..., min_length=4, max_length=2000)
    language: LanguageCode = "auto"
    citizen_name: str = Field(default="Anonymous Citizen", max_length=120)
    ward: str = Field(default="Ward 1", max_length=60)
    channel: str = Field(default="web", max_length=40)
    match_scope: MatchScope = "global"
    dedup_threshold: float | None = Field(default=None, ge=0.40, le=0.98)


class ComplaintRecord(BaseModel):
    """Stored complaint with semantic routing and deduplication metadata."""

    id: str
    text: str
    language: str
    detected_language: str
    citizen_name: str
    ward: str
    channel: str
    created_at: str
    department_id: str
    department_name: str
    routing_confidence: float
    needs_review: bool = False
    department_scores: list[DepartmentScore] = Field(default_factory=list)
    runner_up_departments: list[DepartmentScore] = Field(default_factory=list)
    cluster_id: str
    is_duplicate: bool = False
    duplicate_similarity: float = 1.0
    status: ClusterStatus = "open"
    officer_verified: bool = False
    user_id: str = ""  # owner when filed while logged in; empty for anonymous reports


class ClusterSummary(BaseModel):
    """Deduplicated civic issue cluster aggregating cross-lingual complaints."""

    cluster_id: str
    canonical_title: str
    department_id: str
    department_name: str
    priority: PriorityLevel
    citizens_affected: int
    languages_present: list[str]
    wards_affected: list[str]
    avg_similarity: float
    complaint_ids: list[str]
    complaints: list[ComplaintRecord] = Field(default_factory=list)
    created_at: str
    updated_at: str
    status: ClusterStatus = "open"


class ClusterStatusUpdate(BaseModel):
    """Officer workflow status transition for an issue cluster."""

    status: ClusterStatus


class ReclusterRequest(BaseModel):
    """Dynamic re-clustering request driven by UI DEDUP_THRESHOLD slider."""

    threshold: float = Field(..., ge=0.40, le=0.98)
    match_scope: MatchScope = "global"


class ReclusterResponse(BaseModel):
    """Result after recalculating clusters from cached embeddings."""

    threshold: float
    match_scope: MatchScope
    total_complaints: int
    total_clusters: int
    dedup_reduction_pct: float
    clusters: list[ClusterSummary]


class SubmitComplaintResponse(BaseModel):
    """Response returned immediately after submitting a complaint."""

    complaint: ComplaintRecord
    cluster: ClusterSummary
    merged_with_existing: bool
    dedup_threshold_used: float
    match_scope_used: MatchScope
    model_call: "ModelCallLogEntry | None" = None


class SearchRequest(BaseModel):
    """Cross-lingual semantic search request for municipal officers."""

    query: str = Field(..., min_length=2, max_length=500)
    top_k: int = Field(default=10, ge=1, le=50)
    department_id: str | None = None
    language: str | None = None
    min_score: float | None = None


class SearchResultItem(BaseModel):
    """Ranked complaint hit returned by cross-lingual semantic search."""

    complaint: ComplaintRecord
    similarity: float
    cluster_citizens_affected: int
    cluster_priority: PriorityLevel


class SearchResponse(BaseModel):
    """Full cross-lingual semantic search response."""

    query: str
    detected_query_language: str
    total_matches: int
    results: list[SearchResultItem]
    model_call: "ModelCallLogEntry | None" = None


class EmbeddingPoint2D(BaseModel):
    """Single 2D PCA-projected complaint vector for the Embedding Map."""

    id: str
    text: str
    language: str
    department_id: str
    department_name: str
    cluster_id: str
    ward: str
    citizens_affected: int
    x: float
    y: float


class DepartmentCentroid2D(BaseModel):
    """2D PCA projection of a department routing centroid."""

    department_id: str
    department_name: str
    short_name: str
    color: str
    x: float
    y: float


class EmbeddingMapResponse(BaseModel):
    """2D scatter data combining complaints and department centroids."""

    points: list[EmbeddingPoint2D]
    department_centroids_2d: list[DepartmentCentroid2D]
    explained_variance_ratio: list[float]
    total_points: int


class ModelCallLogEntry(BaseModel):
    """Audit record for a single Param 2 Embedding invocation."""

    call_id: int
    timestamp: str
    purpose: str
    model: str
    mode: Literal["param2_api", "demo_local"]
    endpoint: str
    batch_size: int
    input_chars: int
    dimensions: int
    latency_ms: float
    tokens_used: int
    token_source: Literal["api", "estimated"]
    status: Literal["success", "error"]
    error: str | None = None
    text_previews: list[str] = Field(default_factory=list)


class ModelCallStatsResponse(BaseModel):
    """Live transparency report of all Param 2 API calls made."""

    total_calls: int
    successful_calls: int
    failed_calls: int
    total_texts_embedded: int
    total_tokens_used: int
    total_latency_ms: float
    avg_latency_ms: float
    active_mode: Literal["param2_api", "demo_local"]
    model_name: str
    endpoint: str
    last_api_error: str | None = None
    calls: list[ModelCallLogEntry]


class DashboardStatsResponse(BaseModel):
    """Top-level command center metrics."""

    total_complaints: int
    total_clusters: int
    dedup_reduction_pct: float
    dedup_threshold: float
    languages_active: list[str]
    departments_breakdown: dict[str, int]
    priority_breakdown: dict[str, int]
    model_calls_count: int
    active_mode: Literal["param2_api", "demo_local"]
    last_api_error: str | None = None


# --------------------------------------------------------------------------- #
# Phase 2 features: duplicate shield, feedback learning, related, insights, bulk
# --------------------------------------------------------------------------- #


class PreviewRequest(BaseModel):
    """Dry-run intake: route + duplicate check without persisting anything."""

    text: str = Field(..., min_length=4, max_length=2000)
    ward: str = Field(default="Ward 1", max_length=60)
    match_scope: MatchScope = "global"
    dedup_threshold: float | None = Field(default=None, ge=0.40, le=0.98)


class NearbyCluster(BaseModel):
    """An existing cluster ranked by cosine similarity to a vector."""

    cluster_id: str
    canonical_title: str
    department_name: str
    priority: PriorityLevel
    citizens_affected: int
    languages_present: list[str]
    similarity: float
    would_merge: bool


class PreviewResponse(BaseModel):
    detected_language: str
    department_id: str
    department_name: str
    routing_confidence: float
    needs_review: bool
    runner_up_departments: list[DepartmentScore]
    would_merge: bool
    dedup_threshold_used: float
    match_scope_used: MatchScope
    nearby_clusters: list[NearbyCluster]
    model_call: "ModelCallLogEntry | None" = None


class RelatedClustersResponse(BaseModel):
    cluster_id: str
    related: list[NearbyCluster]


class SimilarComplaintsResponse(BaseModel):
    complaint_id: str
    results: list[SearchResultItem]


class DepartmentCorrection(BaseModel):
    """Officer override of the auto-routed department (teaches the centroid)."""

    department_id: str


class CorrectionResponse(BaseModel):
    complaint: ComplaintRecord
    previous_department_id: str
    previous_department_name: str
    centroid_shift: float
    would_now_route_correctly: bool
    feedback_count: int
    cluster_department_name: str


class ReviewQueueResponse(BaseModel):
    threshold: float
    margin_threshold: float = 0.0
    total: int
    items: list[ComplaintRecord]


class HeatmapMatrix(BaseModel):
    rows: list[str]
    columns: list[str]
    values: list[list[int]]


class WardHotspot(BaseModel):
    ward: str
    complaints: int
    top_department: str
    top_department_share: float


class CohesionAlert(BaseModel):
    cluster_id: str
    canonical_title: str
    members: int
    weakest_complaint_id: str
    weakest_text: str
    weakest_similarity: float


class CrossLingualHighlight(BaseModel):
    cluster_id: str
    canonical_title: str
    languages_present: list[str]
    citizens_affected: int


class InsightsResponse(BaseModel):
    ward_department: HeatmapMatrix
    language_department: HeatmapMatrix
    hotspots: list[WardHotspot]
    cross_lingual_highlights: list[CrossLingualHighlight]
    cohesion_alerts: list[CohesionAlert]
    review_queue_size: int
    officer_corrections: int
    duplicates_avoided: int


class BulkItem(BaseModel):
    text: str = Field(..., min_length=4, max_length=2000)
    language: LanguageCode = "auto"
    citizen_name: str = Field(default="Anonymous Citizen", max_length=120)
    ward: str = Field(default="Ward 1", max_length=60)
    channel: str = Field(default="import", max_length=40)


class BulkRequest(BaseModel):
    items: list[BulkItem] = Field(..., min_length=1, max_length=200)
    match_scope: MatchScope = "global"
    dedup_threshold: float | None = Field(default=None, ge=0.40, le=0.98)


class BulkResponse(BaseModel):
    imported: int
    merged: int
    new_clusters: int
    clusters_touched: int
    needs_review: int
    embed_calls: int
    model_call: "ModelCallLogEntry | None" = None


# --------------------------------------------------------------------------- #
# Citizen-facing (public) shapes: no scores, no other citizens' names or raw texts
# --------------------------------------------------------------------------- #


class PublicDepartment(BaseModel):
    id: str
    name: str
    short_name: str
    color: str


class PublicIssue(BaseModel):
    issue_id: str
    title: str
    department_id: str
    department_name: str
    status: ClusterStatus
    people_affected: int
    wards: list[str]
    updated_at: str


class PublicStatsResponse(BaseModel):
    total_complaints: int
    total_clusters: int
    duplicates_avoided: int


class DemoOfficerResponse(BaseModel):
    officer_key: str


class PublicSubmitResponse(BaseModel):
    complaint_id: str
    department_id: str
    department_name: str
    detected_language: str
    already_reported: bool
    people_affected: int
    issue_id: str
    issue_title: str
    status: ClusterStatus
    routing_confidence: float = 0.0


class PublicPreviewResponse(BaseModel):
    department_name: str
    already_reported: bool
    similar_issues: list[PublicIssue]


class TrackResponse(BaseModel):
    complaint_id: str
    status: ClusterStatus
    department_id: str
    department_name: str
    submitted_at: str
    updated_at: str
    people_affected: int
    issue_id: str
    issue_title: str


class SupportRequest(BaseModel):
    ward: str = Field(default="", max_length=60)
    citizen_name: str = Field(default="Anonymous Citizen", max_length=120)


# ---------------------------------------------------------------- citizen accounts


class RegisterRequest(BaseModel):
    name: str = Field(max_length=80)
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class LoginRequest(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=200)


class DeleteAccountRequest(BaseModel):
    password: str = Field(max_length=200)


class AuthUser(BaseModel):
    id: str
    name: str
    email: str


class AuthResponse(BaseModel):
    token: str
    user: AuthUser


class HistoryItem(BaseModel):
    """One of the signed-in citizen's own reports. Contains only that citizen's own text."""

    complaint_id: str
    text: str
    detected_language: str
    ward: str
    department_id: str
    department_name: str
    status: ClusterStatus
    submitted_at: str
    updated_at: str
    issue_id: str
    issue_title: str
    people_affected: int
    joined_existing: bool
    kind: Literal["report", "support"]


class HistorySummary(BaseModel):
    total: int
    open: int
    in_progress: int
    resolved: int


class HistoryResponse(BaseModel):
    summary: HistorySummary
    matched: int
    items: list[HistoryItem]
