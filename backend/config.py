"""Central configuration and threshold settings for Awaaz."""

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


def _live_key_configured() -> bool:
    key = os.getenv("PARAM2_API_KEY", "").strip().lower()
    placeholders = {"", "your_api_key_here", "<your-bharatgen-api-key>", "changeme", "none", "null"}
    return key not in placeholders or _parse_bool(os.getenv("PARAM2_USE_LIVE_API"), default=False)


# Cosine scales differ between real Param 2 vectors and the offline demo_local math fallback, so the
# defaults are mode-dependent. Live values were calibrated on eval/test_dataset.json (see README).
LIVE_DEDUP_DEFAULT = "0.86"
DEMO_DEDUP_DEFAULT = "0.78"
LIVE_ROUTING_MARGIN_DEFAULT = "0.035"


@dataclass(frozen=True)
class Settings:
    """Immutable runtime settings for Awaaz."""

    app_name: str = "Awaaz"
    app_version: str = "1.0.0"

    # Param 2 Embedding API configuration
    param2_api_key: str = os.getenv("PARAM2_API_KEY", "").strip()
    param2_api_url: str = normalize_embeddings_url(
        os.getenv("PARAM2_API_URL", "https://api-3cf4b59f.bharatgen.com/v1/embeddings")
    )
    param2_model_name: str = os.getenv("PARAM2_MODEL_NAME", "param2-embedding").strip()
    param2_dimensions: int | None = _parse_optional_int(os.getenv("PARAM2_DIMENSIONS", ""))
    param2_use_live_api: bool = _parse_bool(os.getenv("PARAM2_USE_LIVE_API"), default=False)
    # With a live key, silently switching to the offline math fallback would mix incompatible vector
    # spaces in the store, so a live deployment fails closed (friendly "try again") unless overridden.
    param2_fallback_on_connect_error: bool = _parse_bool(
        os.getenv("PARAM2_FALLBACK_ON_CONNECT_ERROR"), default=not _live_key_configured()
    )
    param2_timeout_seconds: float = float(os.getenv("PARAM2_TIMEOUT_SECONDS", "30.0"))
    demo_dimensions: int = 256

    # Similarity & clustering thresholds (AGENTS.md specifies a 0.78 default; live Param 2 default is calibrated to 0.86)
    routing_confidence_threshold: float = float(
        os.getenv("ROUTING_CONFIDENCE_THRESHOLD", "0.28")
    )
    dedup_threshold: float = float(
        os.getenv(
            "DEDUP_THRESHOLD",
            os.getenv(
                "DEDUP_SIMILARITY_THRESHOLD",
                LIVE_DEDUP_DEFAULT if _live_key_configured() else DEMO_DEDUP_DEFAULT,
            ),
        )
    )
    # Flag a routing for officer review when the top-2 department scores are this close (0 disables).
    routing_margin_threshold: float = float(
        os.getenv("ROUTING_MARGIN_THRESHOLD", LIVE_ROUTING_MARGIN_DEFAULT if _live_key_configured() else "0")
    )
    search_min_score: float = float(os.getenv("SEARCH_MIN_SCORE", "0.20"))

    # Product / security settings
    officer_api_key: str = os.getenv("OFFICER_API_KEY", "").strip()
    seed_demo_data: bool = _parse_bool(os.getenv("SEED_DEMO_DATA"), default=False)
    demo_officer_login: bool = _parse_bool(
        os.getenv("DEMO_OFFICER_LOGIN"),
        default=_parse_bool(os.getenv("SEED_DEMO_DATA"), default=False),
    )
    allowed_origins: tuple[str, ...] = tuple(
        o.strip()
        for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
        if o.strip()
    )
    submit_limit_per_hour: int = int(os.getenv("SUBMIT_LIMIT_PER_HOUR", "20"))
    preview_limit_per_10min: int = int(os.getenv("PREVIEW_LIMIT_PER_10MIN", "40"))
    read_limit_per_10min: int = int(os.getenv("READ_LIMIT_PER_10MIN", "120"))

    # Citizen accounts
    session_days: int = int(os.getenv("SESSION_DAYS", "30"))
    register_limit_per_hour: int = int(os.getenv("REGISTER_LIMIT_PER_HOUR", "10"))
    login_limit_per_10min: int = int(os.getenv("LOGIN_LIMIT_PER_10MIN", "10"))

    # Storage paths
    data_dir: Path = Path(os.getenv("DATA_DIR", "").strip() or (BACKEND_DIR / "data"))

    @property
    def is_live_param2_enabled(self) -> bool:
        """Return True only when a non-placeholder API key or explicit keyless local server is enabled."""
        placeholder_keys = {"", "your_api_key_here", "<your-bharatgen-api-key>", "changeme", "none", "null"}
        has_real_key = self.param2_api_key.lower() not in placeholder_keys
        return has_real_key or self.param2_use_live_api


settings = Settings()
