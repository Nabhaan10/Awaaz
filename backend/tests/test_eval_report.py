"""The keyword baseline used in eval/report.py (pure Python word overlap, evaluation only)."""

import importlib.util
from pathlib import Path

spec = importlib.util.spec_from_file_location("eval_report", Path(__file__).resolve().parents[2] / "eval" / "report.py")
report = importlib.util.module_from_spec(spec)
spec.loader.exec_module(report)

DEPTS = [
    {"id": "water", "description": "tap water supply", "prototypes": ["water pipe burst"]},
    {"id": "roads", "description": "potholes on roads", "prototypes": ["big pothole road"]},
]


def test_tokens_handle_indic_scripts_and_case():
    assert report.tokens("Water PIPE") == {"water", "pipe"}
    assert "गड्ढे" in report.tokens("सड़क पर गड्ढे हैं")  # combining marks stay inside the word


def test_keyword_route_picks_best_overlap():
    assert report.keyword_route("pipe burst near my house", DEPTS) == "water"


def test_keyword_route_abstains_on_no_match_or_tie():
    assert report.keyword_route("completely unrelated words", DEPTS) is None
    assert report.keyword_route("water road", DEPTS) is None  # one word each: a tie


def test_cross_language_text_shares_no_words():
    assert report.jaccard("big pothole on the road", "सड़क पर बड़ा गड्ढा") == 0.0
    assert report.jaccard("abc def", "abc def") == 1.0


def test_best_threshold_can_be_the_degenerate_flag_everything_case():
    t, tp, fp, fn = report.best_keyword_threshold([0.0, 0.0, 0.0, 0.0], [True, False, True, False])
    assert t <= 0.011 and (tp, fp, fn) == (2, 2, 0)
