"""Officer analytics & exports. Pure NumPy/stdlib math over cached vectors: ZERO model calls."""

from __future__ import annotations

import csv
import io
from typing import Any

import numpy as np

from engine import l2_normalize_vector
from models import (
    CohesionAlert,
    ComplaintRecord,
    CrossLingualHighlight,
    HeatmapMatrix,
    InsightsResponse,
    SearchResultItem,
    WardHotspot,
)

_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def csv_safe(value: Any) -> str:
    """Neutralise spreadsheet formula injection (citizen text is untrusted)."""
    text = "" if value is None else str(value)
    if text.startswith(_CSV_FORMULA_PREFIXES):
        return "'" + text
    return text


def clusters_to_csv(clusters: list[dict[str, Any]]) -> str:
    """Work-order export: one row per cluster, existing text only (never generated)."""
    buf = io.StringIO()
    writer = csv.writer(buf, lineterminator="\n")
    writer.writerow(
        [
            "cluster_id", "priority", "status", "department", "citizens_affected",
            "wards", "languages", "cohesion", "title", "complaint_ids", "updated_at",
        ]
    )
    for clu in clusters:
        writer.writerow(
            [
                csv_safe(clu["cluster_id"]),
                csv_safe(clu["priority"]),
                csv_safe(clu.get("status", "open")),
                csv_safe(clu["department_name"]),
                clu["citizens_affected"],
                csv_safe("; ".join(clu["wards_affected"])),
                csv_safe("; ".join(clu["languages_present"])),
                clu["avg_similarity"],
                csv_safe(clu["canonical_title"]),
                csv_safe("; ".join(clu["complaint_ids"])),
                csv_safe(clu["updated_at"]),
            ]
        )
    return buf.getvalue()


def similar_complaints(
    complaint_id: str,
    embeddings: np.ndarray,
    complaints: list[dict[str, Any]],
    clusters: list[dict[str, Any]],
    top_k: int = 5,
) -> list[SearchResultItem] | None:
    """Nearest complaints to a stored complaint using its cached vector. None if unknown id."""
    idx = next((i for i, c in enumerate(complaints) if c["id"] == complaint_id), None)
    if idx is None or embeddings is None or idx >= embeddings.shape[0]:
        return None

    sims = embeddings @ embeddings[idx]
    cluster_map = {c["cluster_id"]: c for c in clusters}
    hits: list[SearchResultItem] = []
    for j in np.argsort(-sims):
        if int(j) == idx:
            continue
        raw = complaints[int(j)]
        clu = cluster_map.get(raw["cluster_id"], {})
        hits.append(
            SearchResultItem(
                complaint=ComplaintRecord(**raw),
                similarity=round(float(sims[int(j)]), 4),
                cluster_citizens_affected=int(clu.get("citizens_affected", 1)),
                cluster_priority=clu.get("priority", "Low"),
            )
        )
        if len(hits) >= top_k:
            break
    return hits


def _matrix(rows: list[str], cols: list[str], counts: dict[tuple[str, str], int]) -> HeatmapMatrix:
    return HeatmapMatrix(
        rows=rows,
        columns=cols,
        values=[[counts.get((r, c), 0) for c in cols] for r in rows],
    )


def compute_insights(
    complaints: list[dict[str, Any]],
    clusters: list[dict[str, Any]],
    embeddings: np.ndarray | None,
    departments: list[dict[str, Any]],
    threshold: float,
    cohesion_margin: float = 0.05,
) -> InsightsResponse:
    """Aggregate hotspots, cross-lingual evidence and cohesion alerts from stored state."""
    dept_cols = [d["short_name"] for d in departments]
    dept_short = {d["id"]: d["short_name"] for d in departments}

    ward_counts: dict[tuple[str, str], int] = {}
    lang_counts: dict[tuple[str, str], int] = {}
    ward_totals: dict[str, int] = {}
    for c in complaints:
        dshort = dept_short.get(c["department_id"], c["department_name"])
        ward_counts[(c["ward"], dshort)] = ward_counts.get((c["ward"], dshort), 0) + 1
        lang_counts[(c["detected_language"].upper(), dshort)] = (
            lang_counts.get((c["detected_language"].upper(), dshort), 0) + 1
        )
        ward_totals[c["ward"]] = ward_totals.get(c["ward"], 0) + 1

    wards = sorted(ward_totals, key=lambda w: (-ward_totals[w], w))
    langs = sorted({c["detected_language"].upper() for c in complaints})

    hotspots: list[WardHotspot] = []
    for w in wards[:5]:
        per_dept = {d: ward_counts.get((w, d), 0) for d in dept_cols}
        top_dept = max(dept_cols, key=lambda d: (per_dept[d], d)) if dept_cols else ""
        hotspots.append(
            WardHotspot(
                ward=w,
                complaints=ward_totals[w],
                top_department=top_dept,
                top_department_share=round(per_dept.get(top_dept, 0) / ward_totals[w], 3),
            )
        )

    highlights = sorted(
        (c for c in clusters if len(c["languages_present"]) >= 2),
        key=lambda c: (-len(c["languages_present"]), -c["citizens_affected"], c["cluster_id"]),
    )[:5]

    alerts: list[CohesionAlert] = []
    if embeddings is not None and embeddings.size and complaints:
        idx_by_id = {c["id"]: i for i, c in enumerate(complaints)}
        by_id = {c["id"]: c for c in complaints}
        for clu in clusters:
            member_ids = [m for m in clu["complaint_ids"] if m in idx_by_id and idx_by_id[m] < embeddings.shape[0]]
            if len(member_ids) < 3:
                continue
            vecs = embeddings[[idx_by_id[m] for m in member_ids]]
            centroid = l2_normalize_vector(vecs.mean(axis=0))
            sims = vecs @ centroid
            worst = int(np.argmin(sims))
            if float(sims[worst]) < threshold - cohesion_margin:
                alerts.append(
                    CohesionAlert(
                        cluster_id=clu["cluster_id"],
                        canonical_title=clu["canonical_title"],
                        members=len(member_ids),
                        weakest_complaint_id=member_ids[worst],
                        weakest_text=by_id[member_ids[worst]]["text"][:140],
                        weakest_similarity=round(float(sims[worst]), 4),
                    )
                )
        alerts.sort(key=lambda a: a.weakest_similarity)

    return InsightsResponse(
        ward_department=_matrix(wards, dept_cols, ward_counts),
        language_department=_matrix(langs, dept_cols, lang_counts),
        hotspots=hotspots,
        cross_lingual_highlights=[
            CrossLingualHighlight(
                cluster_id=c["cluster_id"],
                canonical_title=c["canonical_title"],
                languages_present=list(c["languages_present"]),
                citizens_affected=int(c["citizens_affected"]),
            )
            for c in highlights
        ],
        cohesion_alerts=alerts[:5],
        review_queue_size=sum(1 for c in complaints if c.get("needs_review") and not c.get("officer_verified")),
        officer_corrections=sum(1 for c in complaints if c.get("officer_verified")),
        duplicates_avoided=max(0, len(complaints) - len(clusters)),
    )
