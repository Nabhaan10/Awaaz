"""Tests for Phase 2 features: duplicate shield, feedback learning, related, insights, export, bulk."""
import threading

import numpy as np
import pytest
from fastapi.testclient import TestClient

import main as main_mod
from conftest import OFFICER_HEADERS
from embedder import embedder
from engine import apply_department_feedback, assign_complaint_to_cluster, l2_normalize_vector, rank_nearby_clusters
from insights import clusters_to_csv, csv_safe
from models import ComplaintRecord
from storage import LocalStorage

HI_POTHOLE = "गांधी मार्केट चौराहे के पास सड़क पर बड़े गड्ढे हैं, दोपहिया वाहन गिर रहे हैं।"
EN_POTHOLE = "Large potholes near Gandhi Market road are causing two-wheeler accidents."


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setattr(main_mod, "storage", LocalStorage(tmp_path))
    with TestClient(main_mod.app, headers=OFFICER_HEADERS) as c:
        yield c


def _record(i: int) -> ComplaintRecord:
    return ComplaintRecord(
        id=f"C{i}", text="t", language="en", detected_language="en", citizen_name="a", ward="W",
        channel="web", created_at="x", department_id="d", department_name="D",
        routing_confidence=0.5, cluster_id="PENDING",
    )


# --- engine: centroid regression (red-green) ---------------------------------------------------
def test_merged_cluster_centroid_is_mean_of_all_members_including_newest():
    vecs = [l2_normalize_vector(np.array(v, dtype=np.float32)) for v in ([1, 0, 0], [0.9, 0.4, 0], [0.9, 0, 0.4])]
    clusters, comps, cc = [], [], None
    for i, v in enumerate(vecs):
        rec = _record(i)
        _, cc, _ = assign_complaint_to_cluster(v, rec, clusters, cc, comps, np.vstack(vecs[: i + 1]), threshold=0.8)
        comps.append(rec.model_dump())
    assert len(clusters) == 1 and clusters[0]["citizens_affected"] == 3
    assert np.allclose(cc[0], l2_normalize_vector(np.mean(vecs, axis=0)), atol=1e-5)


def test_feedback_moves_centroid_toward_vector_and_stays_unit():
    cents = np.eye(3, dtype=np.float32)
    v = l2_normalize_vector(np.array([0.2, 1.0, 0.0], dtype=np.float32))
    new, shift = apply_department_feedback(cents, 0, v, prior_weight=5)
    assert np.isclose(np.linalg.norm(new[0]), 1.0, atol=1e-5)
    assert float(new[0] @ v) > float(cents[0] @ v)
    assert 0.0 < shift < 1.0
    assert np.array_equal(new[1:], cents[1:]) and np.array_equal(cents, np.eye(3, dtype=np.float32))


def test_rank_nearby_clusters_respects_ward_scope_and_threshold():
    cents = np.array([[1, 0], [0, 1]], dtype=np.float32)
    clusters = [
        {"cluster_id": "A", "canonical_title": "a", "department_name": "D", "priority": "Low",
         "citizens_affected": 1, "languages_present": ["en"], "wards_affected": ["Ward 1"]},
        {"cluster_id": "B", "canonical_title": "b", "department_name": "D", "priority": "Low",
         "citizens_affected": 1, "languages_present": ["en"], "wards_affected": ["Ward 2"]},
    ]
    v = np.array([1, 0], dtype=np.float32)
    g = rank_nearby_clusters(v, clusters, cents, 0.9, "global", "Ward 2", top_n=2)
    assert [n.cluster_id for n in g] == ["A", "B"] and g[0].would_merge and not g[1].would_merge
    w = rank_nearby_clusters(v, clusters, cents, 0.9, "ward", "Ward 2", top_n=2)
    assert not w[0].would_merge  # cluster A not in Ward 2
    assert rank_nearby_clusters(v, [], None, 0.9) == []


# --- API: duplicate shield (public, citizen-safe) ----------------------------------------------
def test_preview_is_read_only_and_exposes_no_technical_fields(client):
    before = client.get("/api/stats").json()
    r = client.post("/api/complaints/preview", json={"text": EN_POTHOLE, "ward": "Ward 12"})
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"department_name", "already_reported", "similar_issues"}
    assert all(set(i) == {"issue_id", "title", "department_id", "department_name", "status", "people_affected", "wards", "updated_at"}
               for i in body["similar_issues"])
    after = client.get("/api/stats").json()
    assert (after["total_complaints"], after["total_clusters"]) == (before["total_complaints"], before["total_clusters"])
    assert after["model_calls_count"] == before["model_calls_count"] + 1
    assert embedder.get_latest_call().purpose.startswith("preview_duplicate_check")


def test_preview_prediction_matches_real_submit(client):
    pv = client.post("/api/complaints/preview", json={"text": HI_POTHOLE}).json()
    sub = client.post("/api/complaints", json={"text": HI_POTHOLE}).json()
    assert pv["already_reported"] == sub["already_reported"]
    assert pv["department_name"] == sub["department_name"]


def test_preview_validation(client):
    assert client.post("/api/complaints/preview", json={"text": "ab"}).status_code == 422


# --- API: bulk import -------------------------------------------------------------------------
def test_bulk_import_uses_one_embed_call(client):
    calls_before = client.get("/api/stats").json()["model_calls_count"]
    items = [{"text": HI_POTHOLE, "ward": "Ward 12"}, {"text": EN_POTHOLE}, {"text": "Streetlights are dark at night on MG Road."}]
    r = client.post("/api/complaints/bulk", json={"items": items, "dedup_threshold": 0.6})
    assert r.status_code == 200
    b = r.json()
    assert b["imported"] == 3 and b["embed_calls"] == 1
    assert b["merged"] + b["new_clusters"] == 3
    assert client.get("/api/stats").json()["model_calls_count"] == calls_before + 1
    stats = client.get("/api/stats").json()
    assert stats["total_complaints"] >= 3


@pytest.mark.parametrize("payload", [{"items": []}, {"items": [{"text": "ok text"}] * 201}, {"items": [{"text": "x"}]}])
def test_bulk_validation(client, payload):
    assert client.post("/api/complaints/bulk", json=payload).status_code == 422


def test_store_stays_consistent_after_bulk(client):
    client.post("/api/complaints/bulk", json={"items": [{"text": f"Garbage not collected on lane {i} for days"} for i in range(6)]})
    st = main_mod.storage
    assert st.load_embeddings().shape[0] == len(st.load_complaints())
    assert st.load_cluster_centroids().shape[0] == len(st.load_clusters())
    assert sum(c["citizens_affected"] for c in st.load_clusters()) == len(st.load_complaints())


def test_concurrent_ingests_do_not_lose_writes(client):
    st = main_mod.storage
    base = len(st.load_complaints())
    dim = st.load_embeddings().shape[1]
    rng = np.random.default_rng(0)

    class Item:
        language, citizen_name, ward, channel = "en", "t", "Ward 1", "web"

        def __init__(self, text):
            self.text = text

    def work(k):
        v = l2_normalize_vector(rng.normal(size=dim).astype(np.float32)).reshape(1, -1)
        main_mod._ingest([Item(f"concurrent complaint number {k}")], v, "global", 0.99)

    threads = [threading.Thread(target=work, args=(k,)) for k in range(8)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    assert len(st.load_complaints()) == base + 8
    assert st.load_embeddings().shape[0] == base + 8


# --- API: similar / related -------------------------------------------------------------------
def test_similar_complaints(client):
    first = client.get("/api/complaints").json()[0]
    r = client.get(f"/api/complaints/{first['id']}/similar?top_k=4")
    assert r.status_code == 200
    res = r.json()["results"]
    assert len(res) == 4 and all(h["complaint"]["id"] != first["id"] for h in res)
    sims = [h["similarity"] for h in res]
    assert sims == sorted(sims, reverse=True)
    assert client.get("/api/complaints/NOPE/similar").status_code == 404


def test_related_clusters(client):
    cid = client.get("/api/clusters").json()[0]["cluster_id"]
    r = client.get(f"/api/clusters/{cid}/related?top_n=3")
    assert r.status_code == 200
    rel = r.json()["related"]
    assert len(rel) == 3 and all(x["cluster_id"] != cid for x in rel)
    assert client.get("/api/clusters/NOPE/related").status_code == 404


# --- API: officer feedback loop ---------------------------------------------------------------
def test_department_correction_teaches_centroid_without_model_calls(client):
    comp = client.get("/api/complaints").json()[0]
    target = next(d for d in client.get("/api/departments").json() if d["id"] != comp["department_id"])
    calls = client.get("/api/stats").json()["model_calls_count"]
    old_centroids = main_mod.storage.load_centroids().copy()

    r = client.post(f"/api/complaints/{comp['id']}/department", json={"department_id": target["id"]})
    assert r.status_code == 200
    body = r.json()
    assert body["complaint"]["department_id"] == target["id"]
    assert body["complaint"]["officer_verified"] is True and body["complaint"]["needs_review"] is False
    assert body["previous_department_id"] == comp["department_id"]
    assert body["feedback_count"] == 1 and 0.0 < body["centroid_shift"] <= 1.0
    assert client.get("/api/stats").json()["model_calls_count"] == calls  # zero model calls

    new_centroids = main_mod.storage.load_centroids()
    changed = [i for i in range(6) if not np.allclose(old_centroids[i], new_centroids[i])]
    assert len(changed) == 1
    assert np.isclose(np.linalg.norm(new_centroids[changed[0]]), 1.0, atol=1e-5)
    depts = {d["id"]: d for d in main_mod.storage.load_departments()}
    assert depts[target["id"]]["feedback_count"] == 1


def test_correction_errors(client):
    comp = client.get("/api/complaints").json()[0]
    assert client.post("/api/complaints/NOPE/department", json={"department_id": "x"}).status_code == 404
    assert client.post(f"/api/complaints/{comp['id']}/department", json={"department_id": "nope"}).status_code == 404


def test_review_queue_drains_after_correction(client):
    # force a low-confidence item into the queue
    st = main_mod.storage
    comps = st.load_complaints()
    comps[0]["needs_review"] = True
    st.save_complaints(comps)
    q = client.get("/api/review-queue").json()
    assert q["total"] >= 1 and q["items"][0]["id"] == comps[0]["id"]
    confs = [i["routing_confidence"] for i in q["items"]]
    assert confs == sorted(confs)
    dept = comps[0]["department_id"]
    client.post(f"/api/complaints/{comps[0]['id']}/department", json={"department_id": dept})
    assert comps[0]["id"] not in [i["id"] for i in client.get("/api/review-queue").json()["items"]]


# --- API: insights ----------------------------------------------------------------------------
def test_insights_matrices_are_consistent(client):
    ins = client.get("/api/insights").json()
    total = client.get("/api/stats").json()["total_complaints"]
    for key in ("ward_department", "language_department"):
        m = ins[key]
        assert len(m["values"]) == len(m["rows"]) and all(len(r) == len(m["columns"]) for r in m["values"])
        assert sum(map(sum, m["values"])) == total
    assert len(ins["ward_department"]["columns"]) == 6
    assert ins["duplicates_avoided"] == total - client.get("/api/stats").json()["total_clusters"]
    assert all(h["top_department_share"] <= 1 for h in ins["hotspots"])
    assert all(len(c["languages_present"]) >= 2 for c in ins["cross_lingual_highlights"])


# --- API: CSV export --------------------------------------------------------------------------
def test_csv_export_headers_and_filter(client):
    r = client.get("/api/export/clusters.csv")
    assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
    assert "attachment" in r.headers["content-disposition"]
    lines = r.text.strip().splitlines()
    assert lines[0].startswith("cluster_id,priority,status")
    total = len(client.get("/api/clusters").json())
    assert len(lines) - 1 >= total  # multi-line cells impossible: titles are single-line snippets
    crit = client.get("/api/export/clusters.csv?priority=Critical").text.strip().splitlines()
    assert len(crit) - 1 == len(client.get("/api/clusters?priority=Critical").json())


@pytest.mark.parametrize("raw", ["=HYPERLINK(\"http://evil\")", "+1+1", "-2+3", "@SUM(A1)", "\tcmd"])
def test_csv_formula_injection_is_neutralised(raw):
    assert csv_safe(raw).startswith("'")
    out = clusters_to_csv([{
        "cluster_id": "C", "priority": "Low", "status": "open", "department_name": "D", "citizens_affected": 1,
        "wards_affected": ["W"], "languages_present": ["en"], "avg_similarity": 1.0, "canonical_title": raw,
        "complaint_ids": ["x"], "updated_at": "t",
    }])
    assert f",{raw}," not in out


def test_csv_safe_leaves_normal_text():
    assert csv_safe("Pothole on MG Road") == "Pothole on MG Road" and csv_safe(None) == ""


def test_embedder_log_has_new_purposes(client):
    client.post("/api/complaints/preview", json={"text": EN_POTHOLE})
    client.post("/api/complaints/bulk", json={"items": [{"text": EN_POTHOLE}]})
    purposes = {c.purpose.split(" ")[0] for c in embedder.get_calls()}
    assert {"preview_duplicate_check", "bulk_import_complaints"} <= purposes
