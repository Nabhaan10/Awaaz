"""Phase 1: verify the Param 2 Embedding API key/endpoint end to end.

Every model call goes through backend/embedder.py (logged, purpose="api_probe").
Fallback to demo_local is DISABLED here: a failure means the live API is not usable.
The API key is never printed. Exit code 0 = live API verified, 1 = failed.
"""

from __future__ import annotations

import json
import os
import socket
import sys
from pathlib import Path
from urllib.parse import urlparse

os.environ["PARAM2_FALLBACK_ON_CONNECT_ERROR"] = "false"
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))

import numpy as np  # noqa: E402

from config import settings  # noqa: E402
from embedder import embedder  # noqa: E402

PAIR_SIMILAR = ("water pipe burst", "पानी की पाइपलाइन फट गई है")  # EN vs HI, same issue
UNRELATED = "streetlight not working at night"


def _check(name: str, ok: bool, detail: str, checks: list[dict]) -> bool:
    checks.append({"check": name, "ok": ok, "detail": detail})
    print(f"[{'PASS' if ok else 'FAIL'}] {name}: {detail}")
    return ok


def main() -> int:
    checks: list[dict] = []
    host = urlparse(settings.param2_api_url).hostname or ""
    key = settings.param2_api_key
    if not _check("api_key_present", bool(key) and key.lower() != "changeme", f"length={len(key)}", checks):
        return 1
    try:
        ip = socket.gethostbyname(host)
        _check("dns_resolves", True, f"{host} -> {ip}", checks)
    except OSError as exc:
        _check("dns_resolves", False,
               f"{host} does not resolve ({exc}). Set PARAM2_API_URL to the exact URL from the BharatGen email.",
               checks)
        return 1
    try:
        vecs = embedder.embed_texts([*PAIR_SIMILAR, UNRELATED], purpose="api_probe")
    except Exception as exc:  # noqa: BLE001 - report any failure, never leak the key
        _check("embedding_call", False, str(exc).replace(key, "***"), checks)
        return 1
    _check("embedding_call", True, f"mode={embedder.active_mode} shape={vecs.shape}", checks)
    last = embedder.get_latest_call()
    _check("live_mode", bool(last and last.mode == "param2_api"), f"mode={last.mode if last else None}", checks)
    _check("unit_norm", bool(np.allclose(np.linalg.norm(vecs, axis=1), 1.0, atol=1e-3)), "rows L2-normalised", checks)
    sim = float(vecs[0] @ vecs[1])
    diff = float(vecs[0] @ vecs[2])
    _check("cross_lingual", sim > diff, f"EN-HI same issue={sim:.3f} vs unrelated={diff:.3f}", checks)
    print(json.dumps({"dimensions": int(vecs.shape[1]), "same_issue_cos": round(sim, 4),
                      "unrelated_cos": round(diff, 4), "model": settings.param2_model_name}))
    return 0 if all(c["ok"] for c in checks) else 1


if __name__ == "__main__":
    sys.exit(main())
