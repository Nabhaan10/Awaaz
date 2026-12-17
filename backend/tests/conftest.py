import os
import sys
from pathlib import Path

import pytest

# Tests never touch the live API or real data dir.
os.environ["PARAM2_API_KEY"] = ""
os.environ["PARAM2_USE_LIVE_API"] = "false"
os.environ["OFFICER_API_KEY"] = "test-officer-key"
os.environ["SEED_DEMO_DATA"] = "true"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

OFFICER_HEADERS = {"X-Officer-Key": "test-officer-key"}


@pytest.fixture(autouse=True)
def _clean_embedder():
    from embedder import embedder
    from security import limiter

    embedder.clear_calls()
    limiter.reset()
    yield
