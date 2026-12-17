"""Evaluation harness for PolyDesk (AGENTS.md compliant).

Computes Routing Accuracy, Deduplication Precision / Recall / F1 at DEDUP_THRESHOLD (live default 0.86, demo 0.78),
and Embedding Latency, routing every embedding call strictly through `backend/embedder.py`.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np

EVAL_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = EVAL_DIR.parent
BACKEND_DIR = PROJECT_ROOT / "backend"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import settings  # noqa: E402
from embedder import embedder  # noqa: E402
from engine import build_department_centroids, route_embedding  # noqa: E402
from seed_data import DEPARTMENTS  # noqa: E402


def run_evaluation(dataset_path: Path | None = None) -> dict:
    """Execute routing, deduplication, and latency benchmarks on test_dataset.json."""
    path = dataset_path or (EVAL_DIR / "test_dataset.json")
    with path.open("r", encoding="utf-8") as f:
        dataset = json.load(f)

    embedder.clear_calls()
    departments = [dict(d) for d in DEPARTMENTS]
    centroids = build_department_centroids(departments)

    # 1. Routing Accuracy Evaluation
    routing_cases = dataset["routing_cases"]
    routing_texts = [c["text"] for c in routing_cases]
    t0 = time.perf_counter()
    routing_vecs = embedder.embed_texts(routing_texts, purpose="eval_routing_batch")
    routing_batch_ms = (time.perf_counter() - t0) * 1000.0

    routing_correct = 0
    per_lang_stats: dict[str, dict[str, int]] = {}
    routing_errors: list[dict] = []
    flagged_for_review = 0
    errors_flagged = 0

    for idx, case in enumerate(routing_cases):
        lang = case["language"]
        per_lang_stats.setdefault(lang, {"correct": 0, "total": 0})
        per_lang_stats[lang]["total"] += 1

        pred_dept, _dept_name, conf, needs_rev, _scores, _runners = route_embedding(
            routing_vecs[idx], centroids, departments
        )
        flagged_for_review += int(needs_rev)
        if pred_dept == case["expected_department"]:
            routing_correct += 1
            per_lang_stats[lang]["correct"] += 1
        else:
            routing_errors.append(
                {
                    "id": case["id"],
                    "language": lang,
                    "expected": case["expected_department"],
                    "predicted": pred_dept,
                    "confidence": conf,
                    "flagged_for_review": bool(needs_rev),
                }
            )
            errors_flagged += int(needs_rev)

    routing_accuracy = (routing_correct / len(routing_cases)) * 100.0 if routing_cases else 0.0

    # 2. Cross-Lingual Deduplication Evaluation
    dedup_pairs = dataset["dedup_pairs"]
    texts_a = [p["text_a"] for p in dedup_pairs]
    texts_b = [p["text_b"] for p in dedup_pairs]

    t1 = time.perf_counter()
    vecs_a = embedder.embed_texts(texts_a, purpose="eval_dedup_left")
    vecs_b = embedder.embed_texts(texts_b, purpose="eval_dedup_right")
    dedup_batch_ms = (time.perf_counter() - t1) * 1000.0

    tp = fp = fn = tn = 0
    threshold = settings.dedup_threshold
    pair_scores: list[dict] = []

    for idx, pair in enumerate(dedup_pairs):
        sim = float(np.dot(vecs_a[idx], vecs_b[idx]))
        pred_dup = sim >= threshold
        truth = bool(pair["is_duplicate"])

        if pred_dup and truth:
            tp += 1
        elif pred_dup and not truth:
            fp += 1
        elif not pred_dup and truth:
            fn += 1
        else:
            tn += 1

        pair_scores.append(
            {
                "id": pair["id"],
                "pair": f"{pair['lang_a'].upper()}-{pair['lang_b'].upper()}",
                "truth": truth,
                "predicted": pred_dup,
                "similarity": round(sim, 4),
            }
        )

    precision = (tp / (tp + fp)) * 100.0 if (tp + fp) else 0.0
    recall = (tp / (tp + fn)) * 100.0 if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0

    # 3. Single-query latency benchmark
    sample_latencies_ms: list[float] = []
    for sample_text in routing_texts[:5]:
        ts = time.perf_counter()
        _ = embedder.embed_single(sample_text, purpose="eval_single_latency")
        sample_latencies_ms.append((time.perf_counter() - ts) * 1000.0)

    avg_single_ms = sum(sample_latencies_ms) / len(sample_latencies_ms)
    call_stats = embedder.get_stats()

    return {
        "mode": call_stats.active_mode,
        "model": call_stats.model_name,
        "last_api_error": call_stats.last_api_error,
        "total_test_cases": len(routing_cases) + len(dedup_pairs),
        "routing": {
            "total": len(routing_cases),
            "correct": routing_correct,
            "accuracy_pct": round(routing_accuracy, 2),
            "per_language": per_lang_stats,
            "errors": routing_errors,
            "flagged_for_review": flagged_for_review,
            "errors_flagged": errors_flagged,
            "batch_latency_ms": round(routing_batch_ms, 2),
        },
        "dedup": {
            "total_pairs": len(dedup_pairs),
            "threshold": threshold,
            "tp": tp,
            "fp": fp,
            "fn": fn,
            "tn": tn,
            "precision_pct": round(precision, 2),
            "recall_pct": round(recall, 2),
            "f1_pct": round(f1, 2),
            "batch_latency_ms": round(dedup_batch_ms, 2),
            "pair_scores": pair_scores,
        },
        "latency": {
            "avg_single_ms": round(avg_single_ms, 2),
            "avg_call_ms": call_stats.avg_latency_ms,
            "total_model_calls": call_stats.total_calls,
            "total_texts_embedded": call_stats.total_texts_embedded,
        },
    }


def format_markdown_report(results: dict) -> str:
    """Format evaluation metrics into a clean Markdown report table."""
    r = results["routing"]
    d = results["dedup"]
    lat = results["latency"]

    lines = [
        "### PolyDesk Evaluation Results",
        "",
        f"- **Active Embedding Mode**: `{results['mode']}` (`{results['model']}`)",
        f"- **Total Labeled Cases**: `{results['total_test_cases']}` ({r['total']} routing + {d['total_pairs']} dedup pairs)",
        f"- **DEDUP_THRESHOLD**: `{d['threshold']}`",
        "",
        "| Metric | Score | Details |",
        "| :--- | :---: | :--- |",
        f"| **Routing Accuracy** | **{r['accuracy_pct']:.1f}%** | {r['correct']} / {r['total']} complaints routed to correct department |",
        f"| **Review-Queue Safety Net** | **{r['errors_flagged']} / {len(r['errors'])}** | misroutes auto-flagged for officer review ({r['flagged_for_review']} of {r['total']} flagged) |",
        f"| **Dedup Precision** | **{d['precision_pct']:.1f}%** | TP={d['tp']}, FP={d['fp']} |",
        f"| **Dedup Recall** | **{d['recall_pct']:.1f}%** | TP={d['tp']}, FN={d['fn']} |",
        f"| **Dedup F1 Score** | **{d['f1_pct']:.1f}%** | Harmonic mean across cross-lingual pairs |",
        f"| **Avg Single-Complaint Latency** | **{lat['avg_single_ms']:.2f} ms** | 1 text via `embedder.py` |",
        f"| **Batch Routing Latency** | **{r['batch_latency_ms']:.2f} ms** | {r['total']} multilingual texts |",
        f"| **Total Logged Model Calls** | **{lat['total_model_calls']}** | {lat['total_texts_embedded']} texts embedded |",
        "",
        "| Language | Routing Correct | Routing Accuracy |",
        "| :--- | :---: | :---: |",
    ]

    for lang in ["en", "hi", "ml", "ta", "mr", "code-mixed"]:
        st = r["per_language"].get(lang, {"correct": 0, "total": 0})
        acc = (st["correct"] / st["total"]) * 100.0 if st["total"] else 0.0
        lines.append(f"| `{lang.upper()}` | {st['correct']} / {st['total']} | {acc:.1f}% |")

    return "\n".join(lines)


if __name__ == "__main__":
    summary = run_evaluation()
    print(format_markdown_report(summary))
    if summary["routing"]["errors"]:
        print("\nRouting Mismatches:", json.dumps(summary["routing"]["errors"], indent=2))
    dedup_mismatches = [p for p in summary["dedup"]["pair_scores"] if p["truth"] != p["predicted"]]
    if dedup_mismatches:
        print("\nDedup Mismatches:", json.dumps(dedup_mismatches, indent=2))
