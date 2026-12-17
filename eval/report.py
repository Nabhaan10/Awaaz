"""Per-query evaluation report: what the product returned for every test case, how often it was right,
and a comparison with plain keyword search.

    python eval/report.py            # writes eval/RESULTS.md (uses the live Param 2 API when PARAM2_API_KEY is set)

Product side: every embedding goes through `backend/embedder.py` (logged), routing/dedup/search are cosine similarity.
Keyword side: a deliberately simple baseline, plain word overlap in pure Python. It uses no model, and it never runs
inside the product. It exists only to show what embeddings add. It is given every advantage that is cheap to give:
the department keyword lists are the same multilingual example sentences the product's centroids are built from,
and the duplicate threshold is the best one for this data set (chosen on the test data itself, so it flatters the baseline).
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import numpy as np

EVAL_DIR = Path(__file__).resolve().parent
BACKEND_DIR = EVAL_DIR.parent / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from config import settings  # noqa: E402
from embedder import embedder  # noqa: E402
from engine import build_department_centroids, route_embedding  # noqa: E402
from seed_data import DEPARTMENTS  # noqa: E402

# Letters, digits and the Indic blocks (Devanagari to Malayalam). Python's \w alone would split Indic words at every vowel sign.
TOKEN = re.compile(r"[\w\u0900-\u0963\u0966-\u0DFF]+", re.UNICODE)


def tokens(text: str) -> set[str]:
    """Lower-cased whole words, including Indic words with their vowel signs."""
    return {t for t in TOKEN.findall(text.lower()) if len(t) >= 2}


def keyword_route(text: str, departments: list[dict]) -> str | None:
    """Department whose example sentences share the most words with the complaint; None on no match or a tie."""
    words = tokens(text)
    scores = []
    for dept in departments:
        vocab: set[str] = set()
        for sentence in [dept["description"], *dept["prototypes"]]:
            vocab |= tokens(sentence)
        scores.append(len(words & vocab))
    best = max(scores)
    if best == 0 or scores.count(best) > 1:
        return None
    return departments[scores.index(best)]["id"]


def jaccard(a: str, b: str) -> float:
    ta, tb = tokens(a), tokens(b)
    return len(ta & tb) / len(ta | tb) if ta | tb else 0.0


def best_keyword_threshold(scores: list[float], truth: list[bool]) -> tuple[float, int, int, int]:
    """Threshold on word overlap with the best F1 (tp, fp, fn at that threshold)."""
    best = (0.0, 0, 0, len(truth))
    best_f1 = -1.0
    for t in sorted({round(s, 4) for s in scores} | {0.01}):
        tp = sum(s >= t and y for s, y in zip(scores, truth, strict=True))
        fp = sum(s >= t and not y for s, y in zip(scores, truth, strict=True))
        fn = sum(s < t and y for s, y in zip(scores, truth, strict=True))
        f1 = 2 * tp / (2 * tp + fp + fn) if (2 * tp + fp + fn) else 0.0
        if f1 > best_f1:
            best_f1, best = f1, (t, tp, fp, fn)
    return best


def pct(n: int, d: int) -> str:
    return f"{100 * n / d:.1f}%" if d else "n/a"


def clip(text: str, n: int = 78) -> str:
    text = text.replace("|", "/").replace("\n", " ")
    return text if len(text) <= n else text[: n - 1] + "…"


def build_report() -> str:
    data = json.loads((EVAL_DIR / "test_dataset.json").read_text(encoding="utf-8"))
    departments = [dict(d) for d in DEPARTMENTS]
    names = {d["id"]: d["short_name"] for d in departments}
    centroids = build_department_centroids(departments)
    embedder.clear_calls()

    # ---- routing ---------------------------------------------------------------------------------------------
    cases = data["routing_cases"]
    vecs = embedder.embed_texts([c["text"] for c in cases], purpose="eval_report_routing")
    rows, prod_ok, kw_ok, kw_none = [], 0, 0, 0
    per_lang: dict[str, list[int]] = {}
    for c, v in zip(cases, vecs, strict=True):
        pred, _n, conf, review, _s, _r = route_embedding(v, centroids, departments)
        kw = keyword_route(c["text"], departments)
        ok, kok = pred == c["expected_department"], kw == c["expected_department"]
        prod_ok, kw_ok, kw_none = prod_ok + ok, kw_ok + kok, kw_none + (kw is None)
        lang = per_lang.setdefault(c["language"], [0, 0, 0])
        lang[0] += 1
        lang[1] += ok
        lang[2] += kok
        rows.append(
            f"| {c['id']} | {c['language'].upper()} | {clip(c['text'])} | {names[c['expected_department']]} | "
            f"{names[pred]} ({conf:.2f}){' ⚑' if review else ''} | {'✅' if ok else '❌'} | "
            f"{names[kw] if kw else 'no match'} | {'✅' if kok else '❌'} |"
        )
    n = len(cases)

    # ---- duplicates ------------------------------------------------------------------------------------------
    pairs = data["dedup_pairs"]
    va = embedder.embed_texts([p["text_a"] for p in pairs], purpose="eval_report_pairs_a")
    vb = embedder.embed_texts([p["text_b"] for p in pairs], purpose="eval_report_pairs_b")
    thr = settings.dedup_threshold
    sims = [float(np.dot(a, b)) for a, b in zip(va, vb, strict=True)]
    truth = [bool(p["is_duplicate"]) for p in pairs]
    ov = [jaccard(p["text_a"], p["text_b"]) for p in pairs]
    k_thr, ktp, kfp, kfn = best_keyword_threshold(ov, truth)
    fixed = 0.30  # a typical word-overlap cut-off, to show a sensible (not best-case) setting
    ftp = sum(o >= fixed and y for o, y in zip(ov, truth, strict=True))
    ffp = sum(o >= fixed and not y for o, y in zip(ov, truth, strict=True))
    ffn = sum(o < fixed and y for o, y in zip(ov, truth, strict=True))
    degenerate = k_thr <= 0.011
    ptp = sum(s >= thr and y for s, y in zip(sims, truth, strict=True))
    pfp = sum(s >= thr and not y for s, y in zip(sims, truth, strict=True))
    pfn = sum(s < thr and y for s, y in zip(sims, truth, strict=True))
    drows = []
    for p, s, o, y in zip(pairs, sims, ov, truth, strict=True):
        drows.append(
            f"| {p['id']} | {p['lang_a'].upper()}↔{p['lang_b'].upper()} | {clip(p['text_a'], 52)} | {clip(p['text_b'], 52)} | "
            f"{'duplicate' if y else 'different'} | {s:.3f} → {'duplicate' if s >= thr else 'different'} "
            f"{'✅' if (s >= thr) == y else '❌'} | {o:.2f} → {'duplicate' if o >= fixed else 'different'} "
            f"{'✅' if (o >= fixed) == y else '❌'} |"
        )

    def f1(tp, fp, fn):
        return f"{100 * 2 * tp / (2 * tp + fp + fn):.1f}%" if (2 * tp + fp + fn) else "n/a"

    # ---- cross-language search: query with one text, find its pair among all the other-language texts -----------
    dup_idx = [i for i, y in enumerate(truth) if y]
    corpus_vecs = vb
    corpus_text = [p["text_b"] for p in pairs]
    hit1 = hit3 = khit1 = khit3 = 0
    for i in dup_idx:
        ranked = list(np.argsort(-(corpus_vecs @ va[i])))
        hit1 += ranked[0] == i
        hit3 += i in ranked[:3]
        qk = [(jaccard(pairs[i]["text_a"], t), j) for j, t in enumerate(corpus_text)]
        kr = [j for _s, j in sorted(qk, key=lambda x: -x[0])]
        khit1 += kr[0] == i and qk[i][0] > 0
        khit3 += i in kr[:3] and qk[i][0] > 0
    q = len(dup_idx)

    stats = embedder.get_stats()
    mode = f"{stats.active_mode} ({stats.model_name})"
    out = [
        "# Awaaz evaluation: test queries, what the product returned, how often it was right",
        "",
        f"Generated by `python eval/report.py` on `eval/test_dataset.json` ({n} complaints, {len(pairs)} pairs). "
        f"Embedding mode: **{mode}**; duplicate threshold **{thr}**. "
        f"Every embedding call went through `backend/embedder.py` ({stats.total_calls} logged calls, {stats.total_texts_embedded} texts).",
        "",
        "## Summary: Awaaz (Param 2 Embedding + cosine similarity) vs plain keyword search",
        "",
        "| Task | Awaaz | Keyword search | Note |",
        "| :-- | :--: | :--: | :-- |",
        f"| Route a complaint to the right department | **{pct(prod_ok, n)}** ({prod_ok}/{n}) | {pct(kw_ok, n)} ({kw_ok}/{n}) | keyword found no unique match for {kw_none} of {n} |",
        f"| Spot duplicate complaints across languages (F1) | **{f1(ptp, pfp, pfn)}** | {f1(ftp, ffp, ffn)} at overlap ≥ {fixed:.2f} | "
        f"best case for keyword is {f1(ktp, kfp, kfn)}, reached only by "
        f"{'calling every pair a duplicate' if degenerate else f'threshold {k_thr:.2f}'} (picked on the test data) |",
        f"| Duplicates found (recall) | **{pct(ptp, ptp + pfn)}** ({ptp}/{ptp + pfn}) | {pct(ftp, ftp + ffn)} ({ftp}/{ftp + ffn}) at ≥ {fixed:.2f} | best case keyword: {pct(ktp, ktp + kfn)} |",
        f"| Wrong duplicate alarms (false positives) | **{pfp}** | {ffp} at ≥ {fixed:.2f} | out of {truth.count(False)} genuinely different pairs; best-case keyword: {kfp} |",
        f"| Cross-language search: right match ranked first | **{pct(hit1, q)}** ({hit1}/{q}) | {pct(khit1, q)} ({khit1}/{q}) | strict: only the paired text counts as right; query in one language, corpus in the other |",
        f"| Cross-language search: right match in top 3 | **{pct(hit3, q)}** ({hit3}/{q}) | {pct(khit3, q)} ({khit3}/{q}) | |",
        "",
        "Why keyword search falls short: a Hindi, Tamil or Malayalam complaint shares almost no *words* with the same problem written "
        "in English, even though the meaning is identical. Param 2 embeddings compare meaning, so the languages meet.",
        "",
        "### Routing accuracy by language",
        "",
        "| Language | Cases | Awaaz correct | Keyword correct |",
        "| :-- | :--: | :--: | :--: |",
    ]
    for lang, (t, a, k) in sorted(per_lang.items()):
        out.append(f"| {lang.upper()} | {t} | {a} ({pct(a, t)}) | {k} ({pct(k, t)}) |")
    out += [
        "",
        "## Test queries: routing",
        "",
        "⚑ = the product flagged the complaint for an officer to check instead of trusting it. Number in brackets = cosine score.",
        "",
        "| ID | Lang | Complaint | Correct department | Awaaz returned | | Keyword returned | |",
        "| :-- | :-- | :-- | :-- | :-- | :--: | :-- | :--: |",
        *rows,
        "",
        "## Test queries: duplicate detection",
        "",
        f"Awaaz calls a pair a duplicate at cosine similarity ≥ {thr}. Keyword search uses word overlap (Jaccard) ≥ {fixed:.2f}.",
        "",
        "| ID | Languages | Complaint A | Complaint B | Truth | Awaaz (similarity) | Keyword (overlap) |",
        "| :-- | :-- | :-- | :-- | :-- | :-- | :-- |",
        *drows,
        "",
        "## Honest limits",
        "",
        f"- Small data set ({n + len(pairs)} cases written by the team), five languages plus code-mixed text. Results show direction, not a benchmark.",
        "- The thresholds were chosen on this same data (see the README calibration note), so real-world numbers will be somewhat lower.",
        "- The keyword baseline is intentionally simple. A tuned search engine with transliteration or translation would do better, "
        "but translation is not allowed in this competition (Param 2 is the only model).",
        "",
    ]
    return "\n".join(out)


if __name__ == "__main__":
    report = build_report()
    (EVAL_DIR / "RESULTS.md").write_text(report, encoding="utf-8")
    print(report.split("### Routing accuracy by language")[0])
