"""Officer authentication, per-client rate limiting and public-output redaction. No model calls."""

from __future__ import annotations

import hmac
import re
import threading
import time
from collections import defaultdict, deque

from fastapi import Header, HTTPException, Request

from config import settings


def require_officer(x_officer_key: str | None = Header(default=None)) -> None:
    """FastAPI dependency guarding every officer-only route (fails closed when unconfigured)."""
    if not settings.officer_api_key:
        raise HTTPException(status_code=503, detail="officer_access_not_configured")
    if not x_officer_key or not hmac.compare_digest(x_officer_key, settings.officer_api_key):
        raise HTTPException(status_code=401, detail="officer_key_invalid")


class RateLimiter:
    """Small in-memory sliding-window limiter, keyed by (bucket, client)."""

    def __init__(self) -> None:
        self._hits: dict[tuple[str, str], deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, bucket: str, client: str, limit: int, window_seconds: float) -> None:
        now = time.monotonic()
        with self._lock:
            q = self._hits[(bucket, client)]
            while q and now - q[0] > window_seconds:
                q.popleft()
            if len(q) >= limit:
                retry = max(1, int(window_seconds - (now - q[0])))
                raise HTTPException(status_code=429, detail="too_many_requests", headers={"Retry-After": str(retry)})
            q.append(now)

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


limiter = RateLimiter()


def client_id(request: Request) -> str:
    return request.client.host if request.client else "unknown"


_PHONE = re.compile(r"(?<!\d)(?:\+?\d[\s\-]?){7,}\d(?!\d)")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)+")
_DEVANAGARI_DIGITS = str.maketrans("०१२३४५६७८९", "0123456789")


def redact(text: str) -> str:
    """Mask phone numbers and e-mail addresses before text is shown to other citizens."""
    normalized = text.translate(_DEVANAGARI_DIGITS)
    if normalized != text and _PHONE.search(normalized):
        text = normalized
    text = _EMAIL.sub("[hidden]", text)
    return _PHONE.sub("[hidden]", text)
