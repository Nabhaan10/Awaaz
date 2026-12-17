"""Product hardening: officer auth, citizen-safe public API, privacy, rate limits, resilience."""
import pytest
from fastapi.testclient import TestClient

import main as main_mod
from conftest import OFFICER_HEADERS
from embedder import embedder
from security import limiter, redact
from storage import LocalStorage

PUBLIC_TEXT = "Big potholes near Gandhi Market road are causing accidents. Call me on 98765 43210 or me@example.com"


@pytest.fixture()
def store(tmp_path, monkeypatch):
    st = LocalStorage(tmp_path)
    monkeypatch.setattr(main_mod, "storage", st)
    return st


@pytest.fixture()
def citizen(store):
    """A plain visitor: no officer key."""
    with TestClient(main_mod.app) as c:
        yield c


@pytest.fixture()
def officer(store):
    with TestClient(main_mod.app, headers=OFFICER_HEADERS) as c:
        yield c


OFFICER_ONLY = [
    ("GET", "/api/stats"), ("GET", "/api/complaints"), ("GET", "/api/clusters"), ("GET", "/api/insights"),
    ("GET", "/api/review-queue"), ("GET", "/api/model-calls"), ("GET", "/api/embeddings/2d"),
    ("GET", "/api/export/clusters.csv"), ("POST", "/api/seed/reset"), ("POST", "/api/search"),
    ("POST", "/api/clusters/recluster"), ("POST", "/api/complaints/bulk"), ("GET", "/api/officer/session"),
    ("GET", "/api/complaints/CMP-1001/similar"), ("GET", "/api/clusters/X/related"),
    ("PATCH", "/api/clusters/X/status"), ("POST", "/api/complaints/CMP-1001/department"),
]


@pytest.mark.parametrize("method,path", OFFICER_ONLY)
def test_officer_routes_reject_anonymous_and_wrong_key(citizen, method, path):
    assert citizen.request(method, path).status_code == 401
    assert citizen.request(method, path, headers={"X-Officer-Key": "nope"}).status_code == 401


def test_officer_routes_fail_closed_when_unconfigured(citizen, monkeypatch):
    object.__setattr__(main_mod.settings, "officer_api_key", "")
    import security
    object.__setattr__(security.settings, "officer_api_key", "")
    try:
        assert citizen.get("/api/stats", headers=OFFICER_HEADERS).status_code == 503
    finally:
        object.__setattr__(security.settings, "officer_api_key", "test-officer-key")
        object.__setattr__(main_mod.settings, "officer_api_key", "test-officer-key")


def test_officer_session_with_valid_key(officer):
    assert officer.get("/api/officer/session").json() == {"ok": True}


def test_health_and_departments_leak_nothing_internal(citizen):
    assert citizen.get("/api/health").json().keys() == {"status", "app", "version"}
    depts = citizen.get("/api/departments").json()
    assert len(depts) == 6 and all(set(d) == {"id", "name", "short_name", "color"} for d in depts)


def test_citizen_submit_response_is_plain_and_private(citizen):
    r = citizen.post("/api/complaints", json={"text": PUBLIC_TEXT, "citizen_name": "Secret Name", "ward": "ward12"})
    assert r.status_code == 200
    body = r.json()
    assert set(body) == {"complaint_id", "department_id", "department_name", "detected_language", "already_reported",
                         "people_affected", "issue_id", "issue_title", "status", "routing_confidence"}
    blob = r.text
    assert "98765" not in blob and "me@example.com" not in blob and "Secret Name" not in blob
    assert "score" not in blob and "model" not in blob.lower() and "threshold" not in blob
    assert "Ward 12" in citizen.get("/api/public/wards").json()


def test_public_stats_and_demo_officer_login(citizen, officer):
    stats = citizen.get("/api/public/stats")
    assert stats.status_code == 200
    assert set(stats.json()) == {"total_complaints", "total_clusters", "duplicates_avoided"}

    demo = citizen.post("/api/officer/demo-login")
    assert demo.status_code == 200
    assert demo.json() == {"officer_key": "test-officer-key"}

    object.__setattr__(main_mod.settings, "demo_officer_login", False)
    try:
        assert citizen.post("/api/officer/demo-login").status_code == 403
    finally:
        object.__setattr__(main_mod.settings, "demo_officer_login", True)


def test_ward_normalization_and_malayalam_pothole_routing(citizen, officer):
    from engine import normalize_ward

    assert normalize_ward("ward12") == "Ward 12"
    assert normalize_ward("WARD-12") == "Ward 12"
    assert normalize_ward("  ward   12 ") == "Ward 12"

    r = citizen.post(
        "/api/complaints",
        json={"text": "വാർഡ് 12-ൽ എന്റെ വീടിനു മുന്നിൽ ഒരുപാട് കുഴികളുണ്ട്.", "ward": "ward12"},
    )
    assert r.status_code == 200
    body = r.json()
    assert body["department_id"] == "roads_potholes"
    assert 0.0 <= body["routing_confidence"] <= 1.0
    stored = officer.get("/api/complaints").json()
    rec = next(c for c in stored if c["id"] == body["complaint_id"])
    assert rec["ward"] == "Ward 12"


def test_citizens_cannot_tune_matching_strictness(citizen):
    """A client-supplied threshold must be ignored (otherwise anyone could force-merge issues)."""
    a = citizen.post("/api/complaints", json={"text": "Streetlights are dead on MG Road", "dedup_threshold": 0.40}).json()
    b = citizen.post("/api/complaints", json={"text": "Garbage is piled up near Nehru Nagar bins", "dedup_threshold": 0.40}).json()
    assert a["issue_id"] != b["issue_id"]


def test_track_returns_safe_fields_only_and_updates_with_status(citizen, officer):
    sub = citizen.post("/api/complaints", json={"text": "Water pipeline burst near Central Park gate", "citizen_name": "Asha"}).json()
    t = citizen.get(f"/api/track/{sub['complaint_id'].lower()}")
    assert t.status_code == 200
    body = t.json()
    assert set(body) == {"complaint_id", "status", "department_id", "department_name", "submitted_at", "updated_at",
                         "people_affected", "issue_id", "issue_title"}
    assert body["status"] == "open" and "Asha" not in t.text
    officer.patch(f"/api/clusters/{sub['issue_id']}/status", json={"status": "in_progress"})
    assert citizen.get(f"/api/track/{sub['complaint_id']}").json()["status"] == "in_progress"
    assert citizen.get("/api/track/CMP-NOPE00").status_code == 404


def test_public_issues_are_redacted_and_filterable(citizen, officer):
    citizen.post("/api/complaints", json={"text": PUBLIC_TEXT, "ward": "Ward 77"})
    issues = citizen.get("/api/public/issues?ward=ward 77").json()
    assert issues and all("Ward 77" in i["wards"] for i in issues)
    assert "98765" not in str(issues) and "@" not in str(issues)
    assert "Ward 77" in citizen.get("/api/public/wards").json()
    assert citizen.get("/api/public/issues?limit=0").status_code == 422


def test_support_adds_a_voice_without_model_calls_and_only_once(citizen, officer):
    first = citizen.post("/api/complaints", json={"text": "Open manhole on the main road near the school", "ward": "Ward 9"}).json()
    calls = officer.get("/api/stats").json()["model_calls_count"]
    r = citizen.post(f"/api/issues/{first['issue_id']}/support", json={"ward": "Ward 9"})
    assert r.status_code == 200 and r.json()["people_affected"] == 2 and r.json()["already_reported"] is True
    assert officer.get("/api/stats").json()["model_calls_count"] == calls
    assert citizen.post(f"/api/issues/{first['issue_id']}/support", json={}).status_code == 429
    assert citizen.post("/api/issues/NOPE/support", json={}).status_code == 404
    # the cluster centroid is still the normalised mean of ALL member vectors
    import numpy as np
    st = main_mod.storage
    clusters, comps, emb, cc = st.load_clusters(), st.load_complaints(), st.load_embeddings(), st.load_cluster_centroids()
    idx = next(i for i, c in enumerate(clusters) if c["cluster_id"] == first["issue_id"])
    rows = [i for i, c in enumerate(comps) if c["id"] in set(clusters[idx]["complaint_ids"])]
    assert len(rows) == 2 and emb.shape[0] == len(comps)
    mean = emb[rows].mean(axis=0)
    assert np.allclose(cc[idx], mean / np.linalg.norm(mean), atol=1e-5)


def test_supporting_a_resolved_issue_reopens_it(citizen, officer):
    first = citizen.post("/api/complaints", json={"text": "Open manhole on the main road near the school"}).json()
    officer.patch(f"/api/clusters/{first['issue_id']}/status", json={"status": "resolved"})
    limiter.reset()
    r = citizen.post(f"/api/issues/{first['issue_id']}/support", json={}).json()
    assert r["status"] == "open"
    assert citizen.get(f"/api/track/{first['complaint_id']}").json()["status"] == "open"


def test_rate_limit_on_submissions(citizen, monkeypatch):
    object.__setattr__(main_mod.settings, "submit_limit_per_hour", 2)
    try:
        codes = [citizen.post("/api/complaints", json={"text": f"Garbage not collected on lane {i}"}).status_code for i in range(3)]
    finally:
        object.__setattr__(main_mod.settings, "submit_limit_per_hour", 20)
    assert codes == [200, 200, 429]


def test_embedding_outage_gives_friendly_503_and_stores_nothing(citizen, monkeypatch):
    def boom(*a, **k):
        raise RuntimeError("upstream down")

    monkeypatch.setattr(embedder, "embed_texts", boom)
    before = len(main_mod.storage.load_complaints())
    r = citizen.post("/api/complaints", json={"text": "Streetlight is broken near my house"})
    assert r.status_code == 503 and r.json()["detail"] == "service_busy" and "upstream" not in r.text
    assert len(main_mod.storage.load_complaints()) == before


def test_empty_production_start_has_no_fabricated_complaints(tmp_path, monkeypatch):
    st = LocalStorage(tmp_path)
    monkeypatch.setattr(main_mod, "storage", st)
    object.__setattr__(main_mod.settings, "seed_demo_data", False)
    try:
        with TestClient(main_mod.app) as c:
            assert c.get("/api/public/issues").json() == []
            assert len(c.get("/api/departments").json()) == 6
            sub = c.post("/api/complaints", json={"text": "No water supply in our lane since two days"})
            assert sub.status_code == 200 and sub.json()["people_affected"] == 1
            assert c.post("/api/seed/reset", headers=OFFICER_HEADERS).status_code == 409
    finally:
        object.__setattr__(main_mod.settings, "seed_demo_data", True)


def test_cors_is_not_wildcard(citizen):
    r = citizen.options("/api/complaints", headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert r.headers.get("access-control-allow-origin") != "*"
    assert "evil.example" not in (r.headers.get("access-control-allow-origin") or "")


@pytest.mark.parametrize("raw,hidden", [
    ("call 98765 43210 now", "98765"), ("+91-9876543210", "9876543210"), ("mail a.b@x.in please", "a.b@x.in"),
    ("फोन ९८७६५४३२१०", "9876543210"),
])
def test_redact_hides_contact_details(raw, hidden):
    out = redact(raw)
    assert hidden not in out and "[hidden]" in out


def test_redact_keeps_ordinary_numbers():
    assert redact("Ward 12, pothole 2 feet deep, 3 days") == "Ward 12, pothole 2 feet deep, 3 days"


def test_issue_titles_are_cut_at_word_boundaries_and_never_empty():
    from engine import _snippet

    long = "Deep dangerous potholes near Gandhi Market junction are causing two-wheeler accidents every morning rush hour"
    out = _snippet(long)
    assert out.endswith("…") and len(out) <= 97 and not out[:-1].endswith(" ")
    assert long.startswith(out[:-1])  # still an existing prefix of the citizen's own words
    assert out.split()[-1].rstrip("…") in long.split()  # no half words
    assert _snippet("  short   text ") == "short text"
    assert _snippet("x" * 300).endswith("…")
