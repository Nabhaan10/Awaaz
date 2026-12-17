"""Calibrated, mode-dependent defaults and the top-2 margin review rule."""
import importlib

import numpy as np
import pytest

import config as config_mod
from engine import l2_normalize_vector, route_embedding
from seed_data import DEPARTMENTS


def _reload(monkeypatch, **env):
    for k in ("PARAM2_API_KEY", "PARAM2_USE_LIVE_API", "DEDUP_THRESHOLD", "DEDUP_SIMILARITY_THRESHOLD", "ROUTING_MARGIN_THRESHOLD"):
        monkeypatch.delenv(k, raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    return importlib.reload(config_mod).settings


@pytest.fixture(autouse=True)
def _restore_config(monkeypatch):
    yield
    monkeypatch.setenv("PARAM2_API_KEY", "")
    importlib.reload(config_mod)


def test_demo_mode_keeps_spec_defaults(monkeypatch):
    s = _reload(monkeypatch, PARAM2_API_KEY="")
    assert s.dedup_threshold == 0.78 and s.routing_margin_threshold == 0.0


def test_live_mode_uses_calibrated_defaults(monkeypatch):
    s = _reload(monkeypatch, PARAM2_API_KEY="k-live-test-value")
    assert s.dedup_threshold == 0.86 and s.routing_margin_threshold == 0.035


def test_env_overrides_always_win(monkeypatch):
    s = _reload(monkeypatch, PARAM2_API_KEY="k-live-test-value", DEDUP_THRESHOLD="0.9", ROUTING_MARGIN_THRESHOLD="0.1")
    assert s.dedup_threshold == 0.9 and s.routing_margin_threshold == 0.1


def test_close_top_two_is_flagged_for_review(monkeypatch):
    import engine

    object.__setattr__(engine.settings, "routing_margin_threshold", 0.05)
    depts = [dict(d) for d in DEPARTMENTS[:3]]
    cents = np.eye(3, dtype=np.float32)
    try:
        ambiguous = l2_normalize_vector(np.array([1.0, 0.98, 0.0], dtype=np.float32))
        clear = l2_normalize_vector(np.array([1.0, 0.2, 0.0], dtype=np.float32))
        assert route_embedding(ambiguous, cents, depts)[3] is True
        assert route_embedding(clear, cents, depts)[3] is False
    finally:
        object.__setattr__(engine.settings, "routing_margin_threshold", 0.0)


def test_margin_rule_disabled_when_zero():
    import engine

    depts = [dict(d) for d in DEPARTMENTS[:3]]
    v = l2_normalize_vector(np.array([1.0, 1.0, 0.0], dtype=np.float32))
    assert engine.settings.routing_margin_threshold == 0.0
    assert route_embedding(v, np.eye(3, dtype=np.float32), depts)[3] is False
