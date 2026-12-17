import os
import sys
from pathlib import Path

import pytest

# Tests never touch the live API or real data dir.
os.environ["PARAM2_API_KEY"] = ""
os.environ["PARAM2_USE_LIVE_API"] = "false"
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture(autouse=True)
def _clean_embedder():
    from embedder import embedder
    embedder.clear_calls()
    yield
