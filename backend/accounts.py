"""Citizen accounts: password hashing, sessions and validation. Pure standard library, zero model calls.

Passwords use scrypt with a per-user salt. Session tokens are random 256-bit values; only their SHA-256
is stored, so a leaked sessions file cannot be replayed. Callers hold the write lock around read-modify-write.
"""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from storage import LocalStorage

_N, _R, _P = 2**14, 8, 1
_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]{2,}$")


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        _, salt_hex, digest_hex = stored.split("$")
        digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt_hex), n=_N, r=_R, p=_P, dklen=32)
        return hmac.compare_digest(digest.hex(), digest_hex)
    except (ValueError, TypeError):
        return False


# Verified against when an e-mail is unknown, so "no such user" costs the same time as "wrong password".
DUMMY_HASH = hash_password(secrets.token_hex(8))


def normalize_email(email: str) -> str:
    return email.strip().lower()


def valid_email(email: str) -> bool:
    return bool(_EMAIL.match(email)) and len(email) <= 254


def valid_password(password: str) -> bool:
    """At least 8 characters, with a letter and a digit (any script counts as a letter)."""
    return len(password) >= 8 and any(ch.isalpha() for ch in password) and any(ch.isdigit() for ch in password)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def find_user_by_email(storage: LocalStorage, email: str) -> dict[str, Any] | None:
    wanted = normalize_email(email)
    return next((u for u in storage.load_users() if u["email"] == wanted), None)


def create_user(storage: LocalStorage, name: str, email: str, password: str) -> dict[str, Any]:
    users = storage.load_users()
    user = {
        "id": f"USR-{uuid.uuid4().hex[:8].upper()}",
        "name": " ".join(name.split()),
        "email": normalize_email(email),
        "password_hash": hash_password(password),
        "created_at": _now().isoformat(),
    }
    users.append(user)
    storage.save_users(users)
    return user


def issue_session(storage: LocalStorage, user_id: str, days: int) -> str:
    token = secrets.token_urlsafe(32)
    now = _now()
    sessions = [s for s in storage.load_sessions() if datetime.fromisoformat(s["expires_at"]) > now]
    sessions.append(
        {"token_hash": _token_hash(token), "user_id": user_id, "created_at": now.isoformat(), "expires_at": (now + timedelta(days=days)).isoformat()}
    )
    storage.save_sessions(sessions)
    return token


def user_for_token(storage: LocalStorage, token: str | None) -> dict[str, Any] | None:
    if not token:
        return None
    wanted = _token_hash(token)
    now = _now()
    session = next(
        (s for s in storage.load_sessions() if hmac.compare_digest(s["token_hash"], wanted) and datetime.fromisoformat(s["expires_at"]) > now),
        None,
    )
    if not session:
        return None
    return next((u for u in storage.load_users() if u["id"] == session["user_id"]), None)


def revoke_token(storage: LocalStorage, token: str) -> None:
    wanted = _token_hash(token)
    storage.save_sessions([s for s in storage.load_sessions() if s["token_hash"] != wanted])


def delete_account(storage: LocalStorage, user_id: str) -> None:
    """Remove the login and detach the user's reports (they stay as anonymous civic records)."""
    storage.save_users([u for u in storage.load_users() if u["id"] != user_id])
    storage.save_sessions([s for s in storage.load_sessions() if s["user_id"] != user_id])
    complaints = storage.load_complaints()
    for c in complaints:
        if c.get("user_id") == user_id:
            c["user_id"] = ""
            c["citizen_name"] = "Anonymous Citizen"
    storage.save_complaints(complaints)
