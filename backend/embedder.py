"""ONLY module in PolyDesk permitted to call the Param 2 Embedding API.

Every embedding request across seeding, complaint intake, cross-lingual search,
and offline evaluation MUST pass through `embedder.embed_texts(...)` so the call
counter and live transparency log capture 100% of model invocations.
"""

from __future__ import annotations

import hashlib
import threading
import time
from datetime import datetime, timezone
from typing import Callable, Iterable, Sequence

import httpx
import numpy as np

from config import settings
from models import ModelCallLogEntry, ModelCallStatsResponse

# Deterministic mathematical fallback lexicon used ONLY when live Param 2 API is unconfigured
# or unreachable during setup (mode="demo_local"). Zero secondary AI/ML models are ever loaded.
_SEMANTIC_CONCEPTS: list[tuple[str, float, tuple[str, ...]]] = [
    # --- 6 Departments from AGENTS.md ---
    (
        "dept_water_supply",
        1.2,
        (
            "water", "tap", "drinking", "pipeline", "pipe", "muddy", "tanker", "paani", "pani", "peene",
            "पानी", "जल", "नल", "पाइपलाइन", "पाइप", "पीने", "गंदा", "बदबूदार",
            "पाणी", "पिण्याचे", "नळाला", "पाईपलाईन", "गढूळ", "दुर्गंधीयुक्त",
            "குடிநீர்", "தண்ணீர்", "குழாய்", "சேறு",
            "കുടിവെള്ള", "പൈപ്പ്", "വെള്ളം", "മലിനജല", "ശുദ്ധജലം",
        ),
    ),
    (
        "dept_roads_potholes",
        1.2,
        (
            "pothole", "potholes", "road", "asphalt", "footpath", "crater", "pavement", "sadak", "khadda", "gaddha", "kuzhi",
            "सड़क", "गड्ढ", "फुटपाथ", "रोड", "गाड़ियां",
            "रस्त्या", "रस्ता", "खड्डे", "खड्डा", "फूटपाथ", "अपघात",
            "சாலை", "குழி", "நடைபாதை", "விபத்து",
            "റോഡ്", "കുഴി", "നടപ്പാത", "അപകട",
        ),
    ),
    (
        "dept_streetlights_electricity",
        1.2,
        (
            "streetlight", "streetlights", "light", "dark", "electricity", "power", "outage", "blackout", "transformer", "spark", "sparking", "wire", "wires", "bijli",
            "स्ट्रीट लाइट", "अंधेर", "बिजली", "ट्रांसफार्मर", "चिंगार", "तार", "कटौती",
            "विजेच्या", "ट्रान्सफॉर्मर", "ठिणग्या", "तारा", "वीज",
            "தெருவிளக்கு", "மின்சாரம்", "மின்", "டிரான்ஸ்பார்மர்", "தீப்பொறி", "துண்டிப்பு",
            "തെരുവുവിളക്ക്", "വൈദ്യുതി", "ട്രാൻസ്ഫോർമർ", "തീപ്പൊരി",
        ),
    ),
    (
        "dept_waste_sanitation",
        1.2,
        (
            "garbage", "trash", "waste", "bins", "stench", "sanitation", "toilet", "filthy", "kachra", "kuda",
            "कचरा", "कूड़े", "कूड़ा", "बदबू", "शौचालय", "गंदगी", "सफाई",
            "कचराकुंड्या", "दुर्गंधी", "साफ",
            "குப்பை", "துர்நாற்றம்",
            "മാലിന്യ", "ചവറ്", "ദുർഗന്ധം",
        ),
    ),
    (
        "dept_drainage_flooding",
        1.2,
        (
            "drain", "drainage", "stormwater", "sewer", "sewage", "flood", "flooding", "flooded", "waterlogging", "waterlogged", "clogged", "choked", "underpass", "naali",
            "नाली", "नाले", "सीवर", "जलभराव", "बाढ़", "जाम",
            "गटार", "सांडपाणी",
            "சாக்கடை", "கழிவுநீர்", "வெள்ளம்", "மழைநீர்", "அடைத்து",
            "ഓട", "അഴുക്കുചാൽ", "വെള്ളക്കെട്ട്", "വെള്ളപ്പൊക്ക", "അടഞ്ഞ",
        ),
    ),
    (
        "dept_public_safety_parks",
        1.2,
        (
            "park", "parks", "garden", "swing", "swings", "slide", "fence", "gate", "bench", "benches", "security", "guard", "stray", "dog", "dogs",
            "पार्क", "उद्यान", "झूले", "गेट", "आवारा कुत्त", "सुरक्षा",
            "उद्यानातील", "झोके", "कंपाऊंड", "भटके कुत्रे",
            "பூங்கா", "ஊஞ்சல்", "வேலி", "தெருநாய்",
            "പാർക്ക്", "ഊഞ്ഞാൽ", "ഗേറ്റ്", "തെരുവുനായ",
        ),
    ),
    # --- Fine-grained specific civic issue axes ---
    (
        "topic_potholes",
        2.6,
        ("pothole", "potholes", "accident", "two-wheeler", "slip", "खड्डे", "खड्डा", "गड्ढ", "குழி", "കുഴി", "kuzhi", "khadda", "अपघात", "വിபத்து"),
    ),
    (
        "topic_streetlights",
        2.8,
        (
            "streetlight", "streetlights", "dark", "night", "unsafe",
            "स्ट्रीट लाइट", "अंधेर", "रात", "असुरक्षित",
            "தெருவிளக்கு", "இரவு", "எரியவில்லை", "பாதுகாப்பற்ற",
            "തെരുവുവിളക്ക്", "രാത്രി", "കത്തുന്നില്ല", "സുരക്ഷിതമല്ല",
        ),
    ),
    (
        "topic_transformer_spark",
        2.6,
        ("transformer", "spark", "sparking", "hanging", "live wire", "ट्रांसफार्मर", "चिंगार", "लटक", "ट्रान्सफॉर्मर", "ठिणग्या", "लोंबकळत", "டிரான்ஸ்பார்மர்", "தீப்பொறி", "ട്രാൻസ്ഫോർമർ", "തീപ്പൊരി"),
    ),
    (
        "topic_power_outage",
        2.6,
        ("outage", "blackout", "six hours", "cut", "कटौती", "மின்சாரம் துண்டிக்க", "വൈദ്യുതി മുടക്കം"),
    ),
    (
        "topic_dirty_water",
        2.6,
        ("muddy", "yellow", "contaminated", "foul", "dirty", "peene", "गंदा", "पीला", "बदबूदार", "गढूळ", "पिवळे", "दुर्गंधीयुक्त", "சேறு", "அசுத்த", "ചെളി", "മലിനജല"),
    ),
    (
        "topic_pipe_burst",
        2.6,
        ("burst", "pipeline", "wasting", "फट गई", "फूट", "पाइपलाइन", "पाईपलाईन", "फुटून", "உடைந்து", "കുടിവെള്ള പൈപ്പ്", "പൊട്ടി", "പാഴായി"),
    ),
    (
        "topic_water_shortage",
        2.6,
        ("zero drinking water", "no tap water", "three days", "tanker", "पानी नहीं आ रहा"),
    ),
    (
        "topic_garbage_dump",
        2.6,
        ("garbage", "bins", "cleared", "uncollected", "कचरा", "कूड़े", "गाड़ी", "कचराकुंड्या", "குப்பை", "മാലിന്യത്തൊട്ടികൾ"),
    ),
    (
        "topic_public_toilet",
        2.6,
        ("toilet", "शौचालय", "filthy", "cleaning staff"),
    ),
    (
        "topic_sewage_drain_flood",
        2.6,
        ("blocked", "drain", "sewage", "flooding", "clogged", "नाली", "सीवर", "जाम", "जलभराव", "സാக்கடை", "ഓട", "അടഞ്ഞ്", "വെള്ളക്കെട്ട്"),
    ),
    (
        "topic_underpass_waterlogging",
        2.6,
        ("underpass", "knee-deep", "waterlogging", "अंडरपास", "घुटनों", "अണ്ടർപാസിൽ", "അണ്ടർപാസിൽ", "മുട്ടോളം"),
    ),
    (
        "topic_park_equipment",
        2.6,
        ("swing", "swings", "slide", "slides", "fence", "gate", "झूले", "बाउंड्री", "झोके", "कंपाऊंड", "ஊஞ்சல்", "ഊഞ്ഞാൽ"),
    ),
    (
        "topic_park_benches_security",
        2.6,
        ("bench", "benches", "security", "guard", "benches toote"),
    ),
    (
        "topic_stray_dogs",
        2.6,
        ("stray", "dog", "dogs", "pack", "आवारा कुत्त", "भटके कुत्रे", "தெருநாய்", "തെരുവുനായ"),
    ),
    # --- Location / Landmark / Ward anchors ---
    ("loc_gandhi_market", 1.8, ("gandhi market", "गांधी मार्केट", "காந்தி மார்க்கெட்", "ഗാന്ധി മാർക്കറ്റ്")),
    ("loc_sector_4", 1.8, ("sector 4", "सेक्टर 4", "सेक्टर ४", "செக்டர் 4", "സെക്ടർ 4")),
    ("loc_central_park", 1.8, ("central park", "सेंट्रल पार्क", "சென்ட்ரல் பார்க்", "സെൻട്രൽ പാർക്ക്")),
    ("loc_nehru_nagar", 1.8, ("nehru nagar", "नेहरू नगर", "நேரு நகர்", "നെഹ്റു നഗർ")),
    ("loc_station_road", 1.8, ("station road", "स्टेशन रोड", "स्टेशन रोडजवळ", "ஸ்டேஷன் ரோடு", "സ്റ്റേഷൻ റോഡ്")),
    ("loc_mg_road", 1.8, ("mg road", "एमजी रोड", "எம்ஜி சாலை", "എംജി റോഡ്")),
    ("loc_ward_5", 1.8, ("ward 5", "वार्ड 5", "வார்டு 5", "വാർഡ് 5")),
    ("loc_rose_garden", 1.8, ("rose garden", "रोज़ गार्डन", "रोझ गार्डन")),
    ("loc_lake_view", 1.8, ("lake view", "लेक व्यू", "ലേക്ക് വ്യൂ")),
    ("loc_ward_16", 1.8, ("ward 16", "വാർഡ് 16")),
    ("loc_shivaji", 1.8, ("shivaji", "शिवाजी")),
    ("loc_anna_nagar", 1.8, ("anna nagar", "அண்ணா நகர்", "अण्णा नगर")),
]


class Param2Embedder:
    """Thread-safe wrapper around BharatGen Param 2 Embedding API with full call telemetry."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._calls: list[ModelCallLogEntry] = []
        self._next_call_id = 1
        self._last_api_error: str | None = None
        self._last_mode_used: str | None = None
        self._unreachable_url: str | None = None
        self._on_log_callbacks: list[Callable[[list[ModelCallLogEntry]], None]] = []

    def register_persistence_hook(
        self,
        existing_calls: Sequence[dict] | None,
        on_update: Callable[[list[ModelCallLogEntry]], None],
    ) -> None:
        """Restore persisted call history on startup and bind a persistence callback."""
        with self._lock:
            if existing_calls:
                self._calls = [ModelCallLogEntry(**item) for item in existing_calls]
                self._next_call_id = max((c.call_id for c in self._calls), default=0) + 1
                for entry in reversed(self._calls):
                    if entry.status == "error" and entry.error:
                        self._last_api_error = entry.error
                        break
                if self._calls:
                    self._last_mode_used = self._calls[-1].mode
            if on_update not in self._on_log_callbacks:
                self._on_log_callbacks.append(on_update)

    @property
    def active_mode(self) -> str:
        if not settings.is_live_param2_enabled:
            return "demo_local"
        if self._last_mode_used == "demo_local" and self._last_api_error:
            return "demo_local"
        return "param2_api"

    def embed_single(self, text: str, purpose: str = "complaint") -> np.ndarray:
        """Embed one text string and return a 1D L2-normalized float32 vector."""
        matrix = self.embed_texts([text], purpose=purpose)
        return matrix[0]

    def embed_query(self, query: str, purpose: str = "officer_search") -> np.ndarray:
        """Embed a search query and return a 1D L2-normalized float32 vector."""
        matrix = self.embed_texts([query], purpose=purpose)
        return matrix[0]

    def embed_texts(self, texts: Iterable[str], purpose: str = "general") -> np.ndarray:
        """Embed texts through Param 2 API (with logged fallback on network error if configured)."""
        cleaned = [str(t).strip() for t in texts]
        if not cleaned:
            dim = settings.param2_dimensions or settings.demo_dimensions
            return np.zeros((0, dim), dtype=np.float32)

        previews = [t[:80] + ("..." if len(t) > 80 else "") for t in cleaned[:5]]
        input_chars = sum(len(t) for t in cleaned)

        if settings.is_live_param2_enabled and self._unreachable_url != settings.param2_api_url:
            started = time.perf_counter()
            try:
                vectors, tokens_used = self._call_param2_api(cleaned)
                latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                with self._lock:
                    self._last_api_error = None
                    self._unreachable_url = None
                    self._last_mode_used = "param2_api"
                self._record_call(
                    purpose=purpose,
                    model=settings.param2_model_name,
                    mode="param2_api",
                    endpoint=settings.param2_api_url,
                    batch_size=len(cleaned),
                    input_chars=input_chars,
                    dimensions=int(vectors.shape[1]),
                    latency_ms=latency_ms,
                    tokens_used=tokens_used,
                    token_source="api",
                    status="success",
                    error=None,
                    text_previews=previews,
                )
                return vectors
            except (httpx.ConnectError, httpx.TimeoutException, httpx.NetworkError) as exc:
                latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                err_msg = (
                    f"{type(exc).__name__}: {exc}. "
                    "Verify PARAM2_API_URL in .env matches the exact BharatGen email endpoint."
                )
                with self._lock:
                    self._last_api_error = err_msg
                    self._unreachable_url = settings.param2_api_url
                self._record_call(
                    purpose=purpose,
                    model=settings.param2_model_name,
                    mode="param2_api",
                    endpoint=settings.param2_api_url,
                    batch_size=len(cleaned),
                    input_chars=input_chars,
                    dimensions=int(settings.param2_dimensions or settings.demo_dimensions),
                    latency_ms=latency_ms,
                    tokens_used=0,
                    token_source="api",
                    status="error",
                    error=err_msg,
                    text_previews=previews,
                )
                if not settings.param2_fallback_on_connect_error:
                    raise RuntimeError(err_msg) from exc
            except Exception as exc:
                latency_ms = round((time.perf_counter() - started) * 1000.0, 2)
                err_msg = f"{type(exc).__name__}: {exc}"
                with self._lock:
                    self._last_api_error = err_msg
                    self._unreachable_url = settings.param2_api_url
                self._record_call(
                    purpose=purpose,
                    model=settings.param2_model_name,
                    mode="param2_api",
                    endpoint=settings.param2_api_url,
                    batch_size=len(cleaned),
                    input_chars=input_chars,
                    dimensions=int(settings.param2_dimensions or settings.demo_dimensions),
                    latency_ms=latency_ms,
                    tokens_used=0,
                    token_source="api",
                    status="error",
                    error=err_msg,
                    text_previews=previews,
                )
                raise

        # Offline deterministic math fallback (demo_local)
        started_demo = time.perf_counter()
        vectors, tokens_used = self._demo_cross_lingual_embed(cleaned)
        latency_ms = round((time.perf_counter() - started_demo) * 1000.0, 2)
        with self._lock:
            self._last_mode_used = "demo_local"
        self._record_call(
            purpose=f"{purpose} (fallback)" if settings.is_live_param2_enabled else purpose,
            model=f"{settings.param2_model_name} (demo_local)",
            mode="demo_local",
            endpoint="local://math-fallback",
            batch_size=len(cleaned),
            input_chars=input_chars,
            dimensions=int(vectors.shape[1]),
            latency_ms=latency_ms,
            tokens_used=tokens_used,
            token_source="estimated",
            status="success",
            error=None,
            text_previews=previews,
        )
        return vectors

    def _call_param2_api(self, texts: list[str]) -> tuple[np.ndarray, int]:
        """Call OpenAI-compatible Param 2 /v1/embeddings endpoint and L2-normalize results."""
        headers = {"Content-Type": "application/json"}
        if settings.param2_api_key:
            headers["Authorization"] = f"Bearer {settings.param2_api_key}"

        payload: dict[str, object] = {
            "model": settings.param2_model_name,
            "input": texts,
        }
        if settings.param2_dimensions is not None:
            payload["dimensions"] = settings.param2_dimensions

        with httpx.Client(timeout=settings.param2_timeout_seconds) as client:
            response = client.post(settings.param2_api_url, headers=headers, json=payload)
            response.raise_for_status()
            body = response.json()

        data = sorted(body.get("data", []), key=lambda item: item.get("index", 0))
        if len(data) != len(texts):
            raise RuntimeError(
                f"Param 2 API returned {len(data)} embeddings for {len(texts)} inputs"
            )

        matrix = np.asarray([item["embedding"] for item in data], dtype=np.float32)
        matrix = _l2_normalize_rows(matrix)
        tokens = int(body.get("usage", {}).get("total_tokens", 0))
        return matrix, tokens

    def _demo_cross_lingual_embed(self, texts: list[str]) -> tuple[np.ndarray, int]:
        """Deterministic mathematical vector fallback when live Param 2 API is unreachable/unconfigured."""
        dim = settings.demo_dimensions
        semantic_block = 192
        out = np.zeros((len(texts), dim), dtype=np.float32)

        for row_idx, text in enumerate(texts):
            lowered = text.lower()
            vec = out[row_idx]

            for concept_idx, (_name, weight, keywords) in enumerate(_SEMANTIC_CONCEPTS):
                hits = sum(1 for kw in keywords if kw in lowered)
                if hits > 0:
                    base = (concept_idx * 4) % semantic_block
                    boost = weight * (1.0 + 0.15 * min(hits - 1, 3))
                    vec[base : base + 4] += boost

            padded = f" {lowered} "
            for i in range(max(0, len(padded) - 2)):
                trigram = padded[i : i + 3]
                digest = hashlib.blake2b(trigram.encode("utf-8"), digest_size=4).digest()
                slot = 192 + (int.from_bytes(digest[:2], "little") % (dim - 192))
                sign = 1.0 if (digest[2] & 1) == 0 else -1.0
                vec[slot] += 0.08 * sign

            if float(np.linalg.norm(vec)) < 1e-6:
                digest = hashlib.blake2b(lowered.encode("utf-8"), digest_size=16).digest()
                for b_idx, byte_val in enumerate(digest):
                    vec[b_idx * (dim // 16)] += ((byte_val / 255.0) - 0.5)

        out = _l2_normalize_rows(out)
        est_tokens = sum(max(1, len(t.split())) for t in texts)
        return out, est_tokens

    def _record_call(
        self,
        *,
        purpose: str,
        model: str,
        mode: str,
        endpoint: str,
        batch_size: int,
        input_chars: int,
        dimensions: int,
        latency_ms: float,
        tokens_used: int,
        token_source: str,
        status: str,
        error: str | None,
        text_previews: list[str],
    ) -> ModelCallLogEntry:
        with self._lock:
            entry = ModelCallLogEntry(
                call_id=self._next_call_id,
                timestamp=datetime.now(timezone.utc).isoformat(),
                purpose=purpose,
                model=model,
                mode=mode,  # type: ignore[arg-type]
                endpoint=endpoint,
                batch_size=batch_size,
                input_chars=input_chars,
                dimensions=dimensions,
                latency_ms=latency_ms,
                tokens_used=tokens_used,
                token_source=token_source,  # type: ignore[arg-type]
                status=status,  # type: ignore[arg-type]
                error=error,
                text_previews=text_previews,
            )
            self._next_call_id += 1
            self._calls.append(entry)
            snapshot = list(self._calls)

        for callback in self._on_log_callbacks:
            callback(snapshot)
        return entry

    def get_calls(self, limit: int | None = None) -> list[ModelCallLogEntry]:
        with self._lock:
            ordered = list(reversed(self._calls))
            return ordered[:limit] if limit else ordered

    def get_latest_call(self) -> ModelCallLogEntry | None:
        with self._lock:
            return self._calls[-1] if self._calls else None

    def get_last_api_error(self) -> str | None:
        with self._lock:
            return self._last_api_error

    def get_stats(self, limit: int = 100) -> ModelCallStatsResponse:
        with self._lock:
            total_calls = len(self._calls)
            successful = sum(1 for c in self._calls if c.status == "success")
            failed = total_calls - successful
            total_texts = sum(c.batch_size for c in self._calls)
            total_tokens = sum(c.tokens_used for c in self._calls)
            total_latency = round(sum(c.latency_ms for c in self._calls), 2)
            avg_latency = round(total_latency / total_calls, 2) if total_calls else 0.0

            return ModelCallStatsResponse(
                total_calls=total_calls,
                successful_calls=successful,
                failed_calls=failed,
                total_texts_embedded=total_texts,
                total_tokens_used=total_tokens,
                total_latency_ms=total_latency,
                avg_latency_ms=avg_latency,
                active_mode=self.active_mode,  # type: ignore[arg-type]
                model_name=settings.param2_model_name,
                endpoint=(
                    settings.param2_api_url
                    if settings.is_live_param2_enabled
                    else "local://math-fallback"
                ),
                last_api_error=self._last_api_error,
                calls=list(reversed(self._calls))[:limit],
            )

    def clear_calls(self) -> None:
        with self._lock:
            self._calls = []
            self._next_call_id = 1
            self._last_api_error = None
            self._last_mode_used = None
            self._unreachable_url = None
            snapshot: list[ModelCallLogEntry] = []
        for callback in self._on_log_callbacks:
            callback(snapshot)


def _l2_normalize_rows(matrix: np.ndarray) -> np.ndarray:
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    norms = np.where(norms < 1e-12, 1.0, norms)
    return (matrix / norms).astype(np.float32)


embedder = Param2Embedder()
