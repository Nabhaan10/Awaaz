import pytest
from fastapi.testclient import TestClient

import main as main_mod
from conftest import OFFICER_HEADERS
from storage import LocalStorage


@pytest.fixture()
def client(tmp_path, monkeypatch):
    st = LocalStorage(tmp_path)
    monkeypatch.setattr(main_mod, "storage", st)
    with TestClient(main_mod.app, headers=OFFICER_HEADERS) as c:
        yield c


def test_health_and_departments(client):
    assert client.get("/api/health").status_code == 200
    assert len(client.get("/api/departments").json()) == 6


def test_model_calls_logged_after_seed(client):
    client.post("/api/seed/reset")
    body = client.get("/api/model-calls").json()
    assert body["total_calls"] >= 2
    assert {c["purpose"] for c in body["calls"]} >= {"seed_department_prototypes"}


def test_search_and_map(client):
    r = client.post("/api/search", json={"query": "water pipe burst"})
    assert r.status_code == 200
    assert client.get("/api/embeddings/2d").status_code == 200
