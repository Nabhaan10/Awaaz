"""Live end-to-end check of the citizen + officer flows against the REAL Param 2 API.

Runs in an isolated temp data dir through FastAPI's TestClient. Exit 0 only if every assertion holds
AND the embedder really used mode=param2_api (no silent demo fallback). Needs PARAM2_API_KEY.
"""
import os
import sys
import tempfile
from pathlib import Path

os.environ["OFFICER_API_KEY"] = "e2e-officer-key"
os.environ["SEED_DEMO_DATA"] = "true"
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from fastapi.testclient import TestClient  # noqa: E402

import main as m  # noqa: E402
from storage import LocalStorage  # noqa: E402

OFFICER = {"X-Officer-Key": "e2e-officer-key"}


def check(cond: bool, msg: str) -> None:
    print(("[PASS] " if cond else "[FAIL] ") + msg)
    if not cond:
        sys.exit(1)


m.storage = LocalStorage(tempfile.mkdtemp())
with TestClient(m.app) as c:
    stats = c.get("/api/stats", headers=OFFICER).json()
    check(stats["active_mode"] == "param2_api" and not stats["last_api_error"], "seeded through live Param 2 API")
    check(stats["total_clusters"] < stats["total_complaints"], f"dedup {stats['total_complaints']} -> {stats['total_clusters']} issues")
    check(c.get("/api/stats").status_code == 401, "officer data is locked without the key")

    hi = "गांधी मार्केट चौराहे के पास सड़क पर बड़े गड्ढे हैं, दोपहिया वाहन गिर रहे हैं।"
    pv = c.post("/api/complaints/preview", json={"text": "Big potholes near Gandhi Market, bikes are slipping"}).json()
    check(pv["department_name"] == "Roads & Potholes", f"citizen preview routes to {pv['department_name']}")
    check(pv["already_reported"] and pv["similar_issues"], "citizen is told the problem is already reported")

    sub = c.post("/api/complaints", json={"text": hi, "ward": "Ward 12"}).json()
    check(sub["already_reported"] and sub["people_affected"] > 8, "Hindi report joins the English/Tamil/Malayalam pothole issue")
    check("score" not in str(sub) and "citizen_name" not in str(sub), "citizen response carries no technical or personal fields")
    check(c.get(f"/api/track/{sub['complaint_id']}").json()["status"] == "open", "complaint can be tracked by number")

    calls = c.get("/api/stats", headers=OFFICER).json()["model_calls_count"]
    sup = c.post(f"/api/issues/{sub['issue_id']}/support", json={"ward": "Ward 12"}).json()
    check(sup["people_affected"] == sub["people_affected"] + 1, "'I am affected too' adds one person")
    check(c.get("/api/stats", headers=OFFICER).json()["model_calls_count"] == calls, "supporting an issue makes zero model calls")

    bulk = c.post("/api/complaints/bulk", headers=OFFICER, json={"items": [{"text": hi}, {"text": "Streetlights are dead on MG Road at night"}]}).json()
    check(bulk["embed_calls"] == 1 and bulk["imported"] == 2, "bulk import used exactly one live embed call")

    tok = c.post("/api/auth/register", json={"name": "E2E Citizen", "email": "e2e@example.com", "password": "monsoon2024"}).json()["token"]
    mine = {"Authorization": f"Bearer {tok}"}
    own = c.post("/api/complaints", json={"text": "Streetlights are off on MG Road at night", "ward": "Ward 3"}, headers=mine).json()
    hist = c.get("/api/me/complaints", headers=mine).json()
    check([i["complaint_id"] for i in hist["items"]] == [own["complaint_id"]], "signed-in report appears in the citizen's own history")
    other = c.post("/api/auth/register", json={"name": "Someone Else", "email": "else@example.com", "password": "monsoon2024"}).json()["token"]
    check(c.get("/api/me/complaints", headers={"Authorization": f"Bearer {other}"}).json()["items"] == [], "another citizen cannot see that history")

    ins = c.get("/api/insights", headers=OFFICER).json()
    check(len(ins["cross_lingual_highlights"]) > 0, "cross-lingual issues exist with live vectors")
print("LIVE E2E OK")
