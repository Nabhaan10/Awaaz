"""Live end-to-end check of the Phase 2 features against the REAL Param 2 API.

Runs in an isolated temp data dir through FastAPI's TestClient. Exit 0 only if every assertion holds
AND the embedder really used mode=param2_api (no silent demo fallback). Needs PARAM2_API_KEY.
"""
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

from fastapi.testclient import TestClient  # noqa: E402

import main as m  # noqa: E402
from storage import LocalStorage  # noqa: E402


def check(cond: bool, msg: str) -> None:
    print(("[PASS] " if cond else "[FAIL] ") + msg)
    if not cond:
        sys.exit(1)


m.storage = LocalStorage(tempfile.mkdtemp())
with TestClient(m.app) as c:
    health = c.get("/api/health").json()
    check(health["active_mode"] == "param2_api" and not health["last_api_error"], "seeded through live Param 2 API")
    check(health["clusters_count"] < health["complaints_count"], f"dedup {health['complaints_count']} -> {health['clusters_count']} clusters")

    pv = c.post("/api/complaints/preview", json={"text": "Big potholes near Gandhi Market, bikes are slipping"}).json()
    check(pv["model_call"]["mode"] == "param2_api" and pv["model_call"]["dimensions"] > 256, "preview used live vectors")
    check(pv["department_name"] == "Roads & Potholes", f"preview routes to {pv['department_name']}")
    check(pv["would_merge"], "preview predicts merge into the seeded pothole cluster")

    before = len(m.storage.load_complaints())
    hi = "गांधी मार्केट चौराहे के पास सड़क पर बड़े गड्ढे हैं, दोपहिया वाहन गिर रहे हैं।"
    bulk = c.post("/api/complaints/bulk", json={"items": [{"text": hi}, {"text": "Streetlights are dead on MG Road at night"}]}).json()
    check(bulk["embed_calls"] == 1 and bulk["imported"] == 2, "bulk import used exactly one live embed call")
    check(len(m.storage.load_complaints()) == before + 2, "bulk persisted")

    comp = c.get("/api/complaints").json()[0]
    target = next(d for d in c.get("/api/departments").json() if d["id"] != comp["department_id"])
    calls = c.get("/api/stats").json()["model_calls_count"]
    fb = c.post(f"/api/complaints/{comp['id']}/department", json={"department_id": target["id"]}).json()
    check(fb["centroid_shift"] < 1.0, f"feedback moved centroid (cos={fb['centroid_shift']})")
    check(c.get("/api/stats").json()["model_calls_count"] == calls, "feedback made zero model calls")

    ins = c.get("/api/insights").json()
    check(len(ins["cross_lingual_highlights"]) > 0, "cross-lingual clusters exist with live vectors")
    check(c.get("/api/export/clusters.csv").status_code == 200, "CSV export")
print("LIVE E2E OK")
