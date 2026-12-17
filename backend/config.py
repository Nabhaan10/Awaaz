"""Central configuration and threshold settings for PolyDesk."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent

# Load .env from project root first, then backend/.env if present
load_dotenv(PROJECT_ROOT / ".env", override=False)
load_dotenv(BACKEND_DIR / ".env", override=False)


def normalize_embeddings_url(raw_url: str) -> str:
    """Normalize a base URL or full URL into a /v1/embeddings endpoint."""
    cleaned = (raw_url or "https://api-3cf4b59f.bharatgen.com/v1/embeddings").strip().rstrip("/")
    if cleaned.endswith("/embeddings"):
        return cleaned
    if cleaned.endswith("/v1"):
        return f"{cleaned}/embeddings"
    return f"{cleaned}/v1/embeddings"


def _parse_optional_int(value: str | None) -> int | None:
    if value is None or not value.strip():
        return None
    return int(value.strip())


def _parse_bool(value: str | None, default: bool = False) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for PolyDesk."""

    app_name: str = "PolyDesk"
    app_version: str = "1.0.0"

    # Param 2 Embedding API configuration
    param2_api_key: str = os.getenv("PARAM2_API_KEY", "").strip()
    param2_api_url: str = normalize_embeddings_url(
        os.getenv("PARAM2_API_URL", "https://api-3cf4b59f.bharatgen.com/v1/embeddings")
    )
    param2_model_name: str = os.getenv("PARAM2_MODEL_NAME", "param2-embedding").strip()
    param2_dimensions: int | None = _parse_optional_int(os.getenv("PARAM2_DIMENSIONS", ""))
    param2_use_live_api: bool = _parse_bool(os.getenv("PARAM2_USE_LIVE_API"), default=False)
    param2_fallback_on_connect_error: bool = _parse_bool(
        os.getenv("PARAM2_FALLBACK_ON_CONNECT_ERROR"), default=True
    )
    param2_timeout_seconds: float = float(os.getenv("PARAM2_TIMEOUT_SECONDS", "30.0"))
    demo_dimensions: int = 256

    # Similarity & clustering thresholds (AGENTS.md specifies DEDUP_THRESHOLD=0.78)
    routing_confidence_threshold: float = float(
        os.getenv("ROUTING_CONFIDENCE_THRESHOLD", "0.28")
    )
    dedup_threshold: float = float(
        os.getenv("DEDUP_THRESHOLD", os.getenv("DEDUP_SIMILARITY_THRESHOLD", "0.78"))
    )
    search_min_score: float = float(os.getenv("SEARCH_MIN_SCORE", "0.20"))

    # Storage paths
    data_dir: Path = BACKEND_DIR / "data"

    @property
    def is_live_param2_enabled(self) -> bool:
        """Return True only when a non-placeholder API key or explicit keyless local server is enabled."""
        placeholder_keys = {"", "your_api_key_here", "<your-bharatgen-api-key>", "changeme", "none", "null"}
        has_real_key = self.param2_api_key.lower() not in placeholder_keys
        return has_real_key or self.param2_use_live_api


settings = Settings()
