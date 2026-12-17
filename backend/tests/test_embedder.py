import dataclasses

import httpx
import numpy as np
import pytest

import embedder as emb_mod
from embedder import embedder


def _live(monkeypatch, handler, fallback=True):
    new = dataclasses.replace(emb_mod.settings, param2_api_key="k", param2_fallback_on_connect_error=fallback,
                              param2_api_url="https://example.test/v1/embeddings")
    monkeypatch.setattr(emb_mod, "settings", new)
    real = httpx.Client
    monkeypatch.setattr(emb_mod.httpx, "Client",
                        lambda **kw: real(transport=httpx.MockTransport(handler), **kw))


def test_demo_mode_is_deterministic_and_normalised():
    a = embedder.embed_texts(["water pipe burst", "पानी की पाइपलाइन फट गई"], purpose="t")
    b = embedder.embed_texts(["water pipe burst"], purpose="t")
    assert np.allclose(np.linalg.norm(a, axis=1), 1, atol=1e-5)
    assert np.allclose(a[0], b[0])
    assert embedder.get_latest_call().mode == "demo_local"


def test_every_call_is_logged():
    embedder.embed_texts(["a", "b", "c"], purpose="x")
    stats = embedder.get_stats()
    assert stats.total_calls == 1 and stats.total_texts_embedded == 3
    assert embedder.get_latest_call().purpose == "x"


def test_live_api_success_logged_and_normalised(monkeypatch):
    def handler(req):
        assert req.headers["authorization"] == "Bearer k"
        n = len(__import__("json").loads(req.content)["input"])
        data = [{"index": i, "embedding": [3.0, 4.0, 0.0]} for i in reversed(range(n))]
        return httpx.Response(200, json={"data": data, "usage": {"total_tokens": 7}})
    _live(monkeypatch, handler)
    out = embedder.embed_texts(["x", "y"], purpose="p")
    assert out.shape == (2, 3) and np.allclose(out[0], [0.6, 0.8, 0])
    call = embedder.get_latest_call()
    assert call.mode == "param2_api" and call.tokens_used == 7 and call.status == "success"


def test_connect_error_falls_back_and_logs(monkeypatch):
    def handler(req):
        raise httpx.ConnectError("boom")
    _live(monkeypatch, handler)
    monkeypatch.setattr(embedder, "_unreachable_url", None)
    embedder.embed_texts(["x"], purpose="p")
    modes = [c.mode for c in embedder.get_calls()]
    assert "demo_local" in modes and embedder.get_stats().failed_calls == 1


def test_connect_error_raises_when_fallback_disabled(monkeypatch):
    def handler(req):
        raise httpx.ConnectError("boom")
    _live(monkeypatch, handler, fallback=False)
    monkeypatch.setattr(embedder, "_unreachable_url", None)
    with pytest.raises(RuntimeError):
        embedder.embed_texts(["x"], purpose="p")


def test_http_401_is_logged_and_raised(monkeypatch):
    _live(monkeypatch, lambda r: httpx.Response(401, json={"error": "bad key"}))
    monkeypatch.setattr(embedder, "_unreachable_url", None)
    with pytest.raises(httpx.HTTPStatusError):
        embedder.embed_texts(["x"], purpose="p")
    assert embedder.get_latest_call().status == "error"


def test_proxy_error_falls_back_instead_of_crashing(monkeypatch):
    def handler(req):
        raise httpx.ProxyError("502 Bad Gateway")
    _live(monkeypatch, handler)
    monkeypatch.setattr(embedder, "_unreachable_url", None)
    out = embedder.embed_texts(["x"], purpose="p")
    assert out.shape[0] == 1 and embedder.get_latest_call().mode == "demo_local"
