"""Hackathon compliance guards: one model, one boundary, no secrets."""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PY = [p for p in list(ROOT.glob("backend/*.py")) + list(ROOT.glob("eval/*.py")) + list(ROOT.glob("scripts/*.py"))]
FORBIDDEN = re.compile(r"^\s*(?:import|from)\s+(openai|anthropic|google\.generativeai|genai|cohere|mistralai|"
                       r"sentence_transformers|transformers|torch|whisper|langchain\w*|ollama|googletrans|"
                       r"deep_translator)\b", re.M)


def test_no_forbidden_ml_imports():
    bad = [str(p) for p in PY if FORBIDDEN.search(p.read_text(encoding="utf-8"))]
    assert not bad, bad


def test_only_embedder_makes_http_calls():
    bad = [p.name for p in PY if p.name != "embedder.py" and re.search(r"\bhttpx\.|requests\.(get|post)", p.read_text(encoding="utf-8"))]
    assert not bad, bad


def test_requirements_have_no_ml_stack():
    reqs = (ROOT / "backend/requirements.txt").read_text().lower()
    for banned in ("torch", "transformers", "sentence-transformers", "openai", "tensorflow"):
        assert banned not in reqs


def test_no_hardcoded_api_keys_in_repo():
    pat = re.compile(r"sk-[A-Za-z0-9_\-]{16,}")
    hits = []
    for p in ROOT.rglob("*"):
        if p.is_file() and ".git" not in p.parts and "node_modules" not in p.parts and p.suffix in {".py", ".md", ".json", ".js", ".jsx", ".yml", ".yaml", ".example", ".env", ".toml"}:
            if pat.search(p.read_text(encoding="utf-8", errors="ignore")):
                hits.append(str(p.relative_to(ROOT)))
    assert not hits, hits
