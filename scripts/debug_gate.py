"""End-to-end diagnostic reproduction script for Gate A and Gate B decisions.

Runs target diagnostic queries through the full pipeline and prints:
- Top-5 retrieved chunks with cosine similarities
- Gate A score and threshold decision
- Raw generated answer (and LLM self-refusal flag)
- Atomic claims extracted and hypothesis strings fed to NLI
- Premise texts built for NLI
- Per-claim entailment / neutral / contradiction probabilities
- Final verdict and which stage caused any abstention

Usage:
    python scripts/debug_gate.py
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from src.config import settings  # noqa: E402
from src.pipeline import answer_question  # noqa: E402
from src.scorers import (  # noqa: E402
    build_hypothesis,
    get_nli_scorer,
    premise_windows,
    split_claims,
)

QUERIES = [
    "whose internship report is this",
    "what is the name of the student",
    "what is the Gate A threshold",
    "which payment gateway is used in the library project",
]


def _build_premises_preview(contexts: list[str], premise_mode: str) -> list[tuple[str, int, str]]:
    """Mirror NLIScorer premise construction so we can inspect exact inputs."""
    premises: list[tuple[str, int, str]] = []
    seen: set[str] = set()

    def _add(text: str, orig: int, ptype: str) -> None:
        norm = " ".join(text.split())
        if norm and norm not in seen:
            seen.add(norm)
            premises.append((text, orig, ptype))

    for idx, ctx in enumerate(contexts):
        _add(ctx, idx, "passage")

    if premise_mode in ("window", "both", "multi_hop"):
        windows = premise_windows(contexts)
        if premise_mode == "window":
            premises.clear()
            seen.clear()
        for w, o in windows:
            _add(w, o, "window")
        if premise_mode == "multi_hop" and len(contexts) >= 2:
            k = min(len(contexts), settings.confidence.multi_hop_top_k)
            for i in range(k):
                for j in range(i + 1, k):
                    _add(f"{contexts[i].strip()} {contexts[j].strip()}", i, "pair")
    return premises


def inspect_query(query: str) -> None:
    print("=" * 80)
    print(f"QUERY: {query}")
    print(
        f"CONFIG: gate_a_threshold={settings.confidence.gate_a_threshold}, "
        f"gate_b_threshold={settings.confidence.gate_b_threshold}, "
        f"composite_threshold={settings.confidence.composite_threshold}, "
        f"nli_premise={settings.confidence.nli_premise!r}, "
        f"nli_hypothesis={settings.confidence.nli_hypothesis!r}"
    )

    res = answer_question(query, persist=False)
    rep = res.confidence
    a = rep.gate_a
    b = rep.gate_b

    print(f"\n[1. RETRIEVAL] {len(res.retrieval.chunks)} chunks in {res.retrieval_ms:.1f} ms")
    for i, ch in enumerate(res.retrieval.chunks[:5], 1):
        rel = a.per_chunk_relevance[i - 1] if i - 1 < len(a.per_chunk_relevance) else None
        rel_str = f"{rel:.4f}" if rel is not None else "n/a"
        src = Path(ch.source).name if ch.source else "unknown"
        snippet = " ".join(ch.text.split())[:160]
        print(f"  [{i}] sim={ch.similarity:.4f} rerank={rel_str} src={src} :: {snippet}...")

    print(
        f"\n[2. GATE A] score={a.score:.4f} threshold={settings.confidence.gate_a_threshold:.2f} "
        f"passed={a.passed} ({a.latency_ms:.1f} ms)"
    )

    if res.generation is None:
        print("\n[3. GENERATION] SKIPPED (Gate A failed)")
    else:
        print(
            f"\n[3. GENERATION] self_refused={res.generation.self_reported_insufficient} "
            f"({res.generation.latency_ms:.1f} ms)"
        )
        print(f"  RAW ANSWER: {res.answer!r}")

    if b is None:
        print("\n[4. GATE B] NOT RUN")
    else:
        nli = get_nli_scorer()
        label_order = getattr(nli, "_label_order", None)
        print(
            f"\n[4. GATE B] score={b.score:.4f} threshold={settings.confidence.gate_b_threshold:.2f} "
            f"passed={b.passed} id2label_order={label_order} ({b.latency_ms:.1f} ms)"
        )
        claims = split_claims(res.answer)
        print(f"  ATOMIC CLAIMS ({len(claims)}):")
        for idx, cl in enumerate(claims, 1):
            hyp = build_hypothesis(cl, query, settings.confidence.nli_hypothesis)
            print(f"    ({idx}) claim={cl!r}")
            print(f"        hypothesis={hyp!r}")

        premises = _build_premises_preview(res.retrieval.contexts, settings.confidence.nli_premise)
        print(f"  PREMISES PASSED TO NLI ({len(premises)} total):")
        for pidx, (ptext, orig, ptype) in enumerate(premises[:8], 1):
            print(f"    P{pidx} [{ptype}, chunk#{orig + 1}, len={len(ptext)}ch]: {' '.join(ptext.split())[:130]}...")
        if len(premises) > 8:
            print(f"    ... (+{len(premises) - 8} more premises)")

        print("  PER-CLAIM NLI PROBABILITIES:")
        for idx, cs in enumerate(b.claims, 1):
            print(
                f"    Claim {idx}: E={cs.entailment:.4f} N={cs.neutral:.4f} C={cs.contradiction:.4f} "
                f"label={cs.taxonomy_label} best_chunk=#{cs.best_context_index + 1}"
            )

    if res.verdict == "abstain_no_context":
        cause = "Gate A (pre-generation retrieval relevance or LLM self-refusal)"
    elif res.verdict == "abstain_ungrounded":
        cause = "Gate B (post-generation NLI groundedness)"
    elif res.verdict == "flag_low_confidence":
        cause = "Composite harmonic score warning (answered)"
    else:
        cause = "None (verified & answered)"
    print(f"\n[5. VERDICT] {res.verdict} | composite={rep.composite:.4f} | CAUSE={cause}")
    print(f"  EXPLANATION: {rep.explanation}")
    print(f"  DISPLAYED:   {res.displayed_answer!r}\n")


def main() -> int:
    for q in QUERIES:
        inspect_query(q)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
