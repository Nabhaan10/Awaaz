"""Citizen accounts and report history: credentials, sessions, ownership, privacy, abuse limits."""
import json

import pytest
from fastapi.testclient import TestClient

import accounts
import main as main_mod
from storage import LocalStorage

GOOD = {"name": "Asha Sharma", "email": "Asha@Example.com", "password": "monsoon2024"}
POTHOLE = "Big pothole near Gandhi Market is causing accidents every morning"


@pytest.fixture()
def store(tmp_path, monkeypatch):
    st = LocalStorage(tmp_path)
    monkeypatch.setattr(main_mod, "storage", st)
    return st


@pytest.fixture()
def client(store):
    with TestClient(main_mod.app) as c:
        yield c


def register(c, **over):
    r = c.post("/api/auth/register", json={**GOOD, **over})
    return r


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def signup(c, email="asha@example.com", name="Asha Sharma"):
    r = register(c, email=email, name=name)
    assert r.status_code == 200, r.text
    return r.json()["token"]


# ---------------------------------------------------------------- register / login


def test_register_login_me_logout_roundtrip(client):
    token = signup(client)
    me = client.get("/api/auth/me", headers=bearer(token)).json()
    assert me["name"] == "Asha Sharma" and me["email"] == "asha@example.com"  # e-mail normalised
    assert "password" not in json.dumps(me)

    login = client.post("/api/auth/login", json={"email": "ASHA@example.com ", "password": GOOD["password"]})
    assert login.status_code == 200
    t2 = login.json()["token"]
    assert t2 != token

    assert client.post("/api/auth/logout", headers=bearer(t2)).status_code == 204
    assert client.get("/api/auth/me", headers=bearer(t2)).status_code == 401
    assert client.get("/api/auth/me", headers=bearer(token)).status_code == 200  # other session unaffected


@pytest.mark.parametrize(
    "over,code",
    [
        ({"email": "not-an-email"}, "invalid_email"),
        ({"password": "short1"}, "weak_password"),
        ({"password": "onlyletters"}, "weak_password"),
        ({"password": "12345678"}, "weak_password"),
        ({"name": "   "}, "invalid_name"),
    ],
)
def test_register_validation_uses_plain_codes(client, over, code):
    r = register(client, **over)
    assert r.status_code == 400 and r.json()["detail"] == code


def test_duplicate_email_is_rejected_case_insensitively(client):
    signup(client)
    r = register(client, email="ASHA@EXAMPLE.COM")
    assert r.status_code == 409 and r.json()["detail"] == "email_taken"


def test_wrong_password_and_unknown_user_look_identical(client):
    signup(client)
    a = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "wrongpass1"})
    b = client.post("/api/auth/login", json={"email": "nobody@example.com", "password": "wrongpass1"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json() == {"detail": "invalid_credentials"}


def test_passwords_and_tokens_are_never_stored_in_clear(client, store):
    token = signup(client)
    raw = store.users_path.read_text() + store.sessions_path.read_text()
    assert GOOD["password"] not in raw
    assert token not in raw
    assert store.load_users()[0]["password_hash"].startswith("scrypt$")


def test_each_password_gets_its_own_salt():
    assert accounts.hash_password("monsoon2024") != accounts.hash_password("monsoon2024")
    h = accounts.hash_password("monsoon2024")
    assert accounts.verify_password("monsoon2024", h) and not accounts.verify_password("monsoon2025", h)
    assert not accounts.verify_password("x", "garbage")


def test_expired_sessions_stop_working(client, store):
    token = signup(client)
    sessions = store.load_sessions()
    sessions[0]["expires_at"] = "2000-01-01T00:00:00+00:00"
    store.save_sessions(sessions)
    assert client.get("/api/auth/me", headers=bearer(token)).status_code == 401


def test_login_guessing_is_rate_limited_per_email_even_from_many_clients(client, monkeypatch):
    signup(client)
    for _ in range(10):
        client.post("/api/auth/login", json={"email": "asha@example.com", "password": "wrongpass1"})
    r = client.post("/api/auth/login", json={"email": "asha@example.com", "password": GOOD["password"]})
    assert r.status_code == 429 and "Retry-After" in r.headers


def test_registration_is_rate_limited(client):
    for i in range(10):
        assert register(client, email=f"u{i}@example.com").status_code == 200
    assert register(client, email="late@example.com").status_code == 429


# ---------------------------------------------------------------- history


def test_history_requires_login(client):
    assert client.get("/api/me/complaints").status_code == 401
    assert client.get("/api/me/complaints", headers=bearer("forged")).status_code == 401


def test_signed_in_report_appears_in_history_and_anonymous_does_not(client):
    token = signup(client)
    mine = client.post("/api/complaints", json={"text": POTHOLE, "ward": "Ward 12"}, headers=bearer(token)).json()
    client.post("/api/complaints", json={"text": "Tap water is muddy in Sector 4 since Tuesday"})  # anonymous

    h = client.get("/api/me/complaints", headers=bearer(token)).json()
    assert [i["complaint_id"] for i in h["items"]] == [mine["complaint_id"]]
    item = h["items"][0]
    assert item["text"] == POTHOLE and item["ward"] == "Ward 12" and item["kind"] == "report"
    assert h["summary"] == {"total": 1, "open": 1, "in_progress": 0, "resolved": 0}


def test_one_citizen_can_never_see_anothers_history(client):
    a = signup(client, "a@example.com", "A")
    b = signup(client, "b@example.com", "B")
    client.post("/api/complaints", json={"text": "Streetlights are dead on MG Road for a week"}, headers=bearer(a))
    assert client.get("/api/me/complaints", headers=bearer(b)).json()["items"] == []
    assert len(client.get("/api/me/complaints", headers=bearer(a)).json()["items"]) == 1


def test_history_status_follows_officer_updates_and_filters(client):
    token = signup(client)
    r = client.post("/api/complaints", json={"text": POTHOLE}, headers=bearer(token)).json()
    client.patch(f"/api/clusters/{r['issue_id']}/status", json={"status": "resolved"}, headers={"X-Officer-Key": "test-officer-key"})
    h = client.get("/api/me/complaints", headers=bearer(token)).json()
    assert h["items"][0]["status"] == "resolved" and h["summary"]["resolved"] == 1
    assert client.get("/api/me/complaints?status=open", headers=bearer(token)).json()["items"] == []
    assert len(client.get("/api/me/complaints?status=resolved", headers=bearer(token)).json()["items"]) == 1
    assert client.get("/api/me/complaints?status=bogus", headers=bearer(token)).status_code == 422


def test_history_search_matches_text_and_number(client):
    token = signup(client)
    a = client.post("/api/complaints", json={"text": POTHOLE}, headers=bearer(token)).json()
    client.post("/api/complaints", json={"text": "Garbage bins at Nehru Nagar are not cleared for five days"}, headers=bearer(token))
    got = client.get("/api/me/complaints?q=pothole", headers=bearer(token)).json()
    assert got["matched"] == 1 and got["summary"]["total"] == 2  # summary ignores filters
    assert client.get(f"/api/me/complaints?q={a['complaint_id'].lower()}", headers=bearer(token)).json()["matched"] == 1


def test_affected_too_is_saved_to_history_as_support(client):
    token = signup(client)
    first = client.post("/api/complaints", json={"text": POTHOLE}).json()  # someone else, anonymous
    r = client.post(f"/api/issues/{first['issue_id']}/support", json={}, headers=bearer(token))
    assert r.status_code == 200
    item = client.get("/api/me/complaints", headers=bearer(token)).json()["items"][0]
    assert item["kind"] == "support" and item["joined_existing"] is True and item["people_affected"] == first["people_affected"] + 1


def test_report_uses_account_name_when_none_given(client, store):
    token = signup(client)
    client.post("/api/complaints", json={"text": POTHOLE, "citizen_name": "Anonymous Citizen"}, headers=bearer(token))
    assert store.load_complaints()[-1]["citizen_name"] == "Asha Sharma"


def test_stale_token_on_submit_falls_back_to_anonymous(client, store):
    r = client.post("/api/complaints", json={"text": POTHOLE}, headers=bearer("expired-token"))
    assert r.status_code == 200 and store.load_complaints()[-1]["user_id"] == ""


# ---------------------------------------------------------------- privacy


def test_deleting_account_removes_login_and_detaches_reports(client, store):
    token = signup(client)
    client.post("/api/complaints", json={"text": POTHOLE}, headers=bearer(token))
    bad = client.post("/api/auth/delete-account", json={"password": "wrongpass1"}, headers=bearer(token))
    assert bad.status_code == 401 and store.load_users()

    ok = client.post("/api/auth/delete-account", json={"password": GOOD["password"]}, headers=bearer(token))
    assert ok.status_code == 204
    assert store.load_users() == [] and store.load_sessions() == []
    c = store.load_complaints()[-1]
    assert c["user_id"] == "" and c["citizen_name"] == "Anonymous Citizen"
    assert client.post("/api/auth/login", json={"email": GOOD["email"], "password": GOOD["password"]}).status_code == 401


def test_history_response_never_exposes_credentials_or_other_people(client):
    token = signup(client)
    client.post("/api/complaints", json={"text": POTHOLE}, headers=bearer(token))
    body = client.get("/api/me/complaints", headers=bearer(token)).text.lower()
    for leaked in ("password", "scrypt", "token_hash", "asha@example.com", "user_id"):
        assert leaked not in body


def test_cors_allows_authorization_header_only_for_listed_origins(client):
    ok = client.options(
        "/api/me/complaints",
        headers={"Origin": "http://localhost:5173", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization"},
    )
    assert ok.status_code == 200 and "authorization" in ok.headers["access-control-allow-headers"].lower()
    bad = client.options(
        "/api/me/complaints",
        headers={"Origin": "https://evil.example", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization"},
    )
    assert "access-control-allow-origin" not in bad.headers
