"""Unit tests for Gate A status/threshold alignment and Gate B false-abstain fixes."""

from __future__ import annotations

from types import SimpleNamespace

from src import ui
from src.confidence import ConfidenceEvaluator, ConfidenceReport, GateAResult, GateBResult
from src.config import ConfidenceConfig
from src.retriever import RetrievalResult, RetrievedChunk
from src.scorers import NLIScorer, build_hypothesis, split_claims


class _Id2LabelStubNLI(NLIScorer):
    """Stub NLIScorer with a custom model.config.id2label ordering."""

    def __init__(self, rows: list[list[float]], id2label: dict[int | str, str]):
        super().__init__(model_name="stub-id2label")
        self._rows = rows
        self._id2label = id2label
        self.seen_pairs: list[tuple[str, str]] = []

    def _ensure(self):
        rows = self._rows
        seen = self.seen_pairs

        class _Cfg:
            def __init__(self, mapping):
                self.id2label = mapping

        class _Model:
            def __init__(self, mapping):
                self.config = _Cfg(mapping)

            def predict(self, pairs, show_progress_bar=False, batch_size=32):  # noqa: ARG002
                seen.extend(pairs)
                return [list(r) for r in rows[: len(pairs)]]

        return _Model(self._id2label)

    def _softmax_rows(self, logits):
        return [list(r) for r in logits]


def test_short_name_answer_with_supporting_passage_not_abstained():
    """(1) Short-name / extractive answer matching passage verbatim must not abstain."""
    passage = (
        "LAKSHMI NARAIN COLLEGE OF TECHNOLOGY, BHOPAL. "
        "Acknowledgement: I, Shahnawaj Khan (Enrollment No. 0103AL21376), "
        "would like to convey my sincere gratitude to my guide."
    )
    # Simulate DeBERTa scoring neutral (0.026 entailment) on third-person phrasing
    scorer = _Id2LabelStubNLI(
        rows=[[0.001, 0.026, 0.973]],
        id2label={0: "contradiction", 1: "entailment", 2: "neutral"},
    )
    nli_score, claims = scorer.faithfulness(
        "This internship report belongs to Shahnawaj Khan (Enrollment No. 0103AL21376) [4].",
        [passage],
        question="whose internship report is this",
        mode="claim_clean",
        premise="both",
    )
    assert len(claims) == 1
    assert nli_score >= 0.25
    assert claims[0].is_supported

    ev = ConfidenceEvaluator(ConfidenceConfig())
    ga = GateAResult(
        score=0.55,
        passed=True,
        rerank_relevancy=0.55,
        top_similarity=0.55,
        mean_similarity=0.50,
        similarity_margin=0.05,
        threshold=0.45,
    )
    gb = GateBResult(
        score=nli_score,
        passed=nli_score >= ev.cfg.gate_b_threshold,
        nli_faithfulness=nli_score,
        claims=claims,
        threshold=ev.cfg.gate_b_threshold,
    )
    rep = ev.decide(ga, gb)
    assert not rep.abstained
    assert rep.verdict in ("answer", "flag_low_confidence")


def test_citation_and_markdown_cleaned_before_nli():
    """(2) Citations, markdown, and INSUFFICIENT_CONTEXT are stripped before NLI."""
    raw = "**The library project** uses `Razorpay` [1][2, 3]."
    cleaned = split_claims(raw)
    assert cleaned == ["The library project uses Razorpay."]

    hyp = build_hypothesis(
        "Shahnawaj Khan [4] INSUFFICIENT_CONTEXT",
        "whose internship report is this",
        "claim_clean",
    )
    assert "[4]" not in hyp
    assert "INSUFFICIENT_CONTEXT" not in hyp
    assert "whose internship report is this" in hyp
    assert "Shahnawaj Khan" in hyp


def test_gate_a_below_threshold_shows_failed_and_downstream_skipped():
    """(3) Gate A failure must render FAILED (not PASS) and downstream stages SKIPPED."""
    ga = GateAResult(
        score=0.12,
        passed=False,
        rerank_relevancy=0.12,
        top_similarity=0.20,
        mean_similarity=0.15,
        similarity_margin=0.02,
        threshold=0.45,
    )
    rep = ConfidenceEvaluator(ConfidenceConfig()).decide(ga, None)
    assert rep.verdict == "abstain_no_context"
    assert rep.generation_skipped

    fake_res = SimpleNamespace(
        retrieval=RetrievalResult(
            query="who won the 2030 world cup",
            chunks=[RetrievedChunk(text="irrelevant", source="notes.md", similarity=0.20)],
        ),
        retrieval_ms=10.0,
        generation=None,
        confidence=rep,
        total_ms=25.0,
    )
    timeline = ui.pipeline_timeline_html(fake_res, baseline=False, prompt_only=False)
    assert "0.12 failed" in timeline
    assert "0.12 passed" not in timeline
    assert "skipped (0 tok)" in timeline
    assert "not run" in timeline
    assert "skipped (Gate A)" in timeline

    bar = ui.score_bar_html("Gate A", 0.12, 0.45, "desc", passed=ga.passed)
    assert "BELOW" in bar
    assert "PASS" not in bar


def test_unsupported_or_contradicted_answer_still_abstained():
    """(4) Genuinely unsupported or contradicted claims must still trigger abstention."""
    passage = "A conventional RAG pipeline has five stages: ingestion, chunking, retrieval, augmentation, generation."

    # Unsupported fabricated entity ("Google" is not in passage)
    unsupported_scorer = _Id2LabelStubNLI(
        rows=[[0.01, 0.02, 0.97]],
        id2label={0: "contradiction", 1: "entailment", 2: "neutral"},
    )
    u_score, u_claims = unsupported_scorer.faithfulness(
        "The internship was completed at Google.",
        [passage],
        question="where was the internship completed",
        mode="claim_clean",
        premise="both",
    )
    assert u_score < 0.25
    assert not u_claims[0].is_supported

    # Contradicted claim ("eleven stages" vs "five stages")
    contra_scorer = _Id2LabelStubNLI(
        rows=[[0.95, 0.01, 0.04]],
        id2label={0: "contradiction", 1: "entailment", 2: "neutral"},
    )
    c_score, c_claims = contra_scorer.faithfulness(
        "A RAG pipeline has eleven stages.",
        [passage],
        question="how many stages does a RAG pipeline have",
        mode="claim_clean",
        premise="both",
    )
    assert c_claims[0].is_contradicted
    assert c_score < 0.25

    ev = ConfidenceEvaluator(ConfidenceConfig())
    ga = GateAResult(
        score=0.80,
        passed=True,
        rerank_relevancy=0.80,
        top_similarity=0.80,
        mean_similarity=0.75,
        similarity_margin=0.05,
        threshold=0.45,
    )
    gb = GateBResult(score=c_score, passed=False, nli_faithfulness=c_score, claims=c_claims, threshold=0.25)
    rep: ConfidenceReport = ev.decide(ga, gb)
    assert rep.abstained
    assert rep.verdict == "abstain_ungrounded"


def test_nli_label_order_read_from_id2label():
    """(5) Label index mapping must read model.config.id2label (e.g. entailment at index 0)."""
    # Non-default order: {0: "entailment", 1: "neutral", 2: "contradiction"}
    scorer = _Id2LabelStubNLI(
        rows=[[0.91, 0.07, 0.02]],
        id2label={"0": "ENTAILMENT", "1": "NEUTRAL", "2": "CONTRADICTION"},
    )
    claims = scorer.score_claims(
        ["The sky is blue."],
        ["The sky appears blue during the day."],
        mode="claim_clean",
        premise="passage",
    )
    assert claims[0].entailment == 0.91
    assert claims[0].neutral == 0.07
    assert claims[0].contradiction == 0.02
    assert claims[0].is_supported


def test_multi_passage_dual_id_claim_not_abstained():
    """(6) Combined dual-ID answer citing two passages passes Gate B while fabricated ID fails."""
    p1 = "Source: Internship_Report_skhan.pdf | Page: 3\nI, Shahnawaj Khan (Enrollment No. 0103AL21376), submit this report."
    p2 = "Source: Internship_Report_skhan.pdf | Page: 1\nSubmitted by Shahnawaj Khan [0103AL241376]."
    scorer = _Id2LabelStubNLI(
        rows=[[0.02, 0.015, 0.965]] * 8,
        id2label={0: "contradiction", 1: "entailment", 2: "neutral"},
    )
    score_ok, claims_ok = scorer.faithfulness(
        "Shahnawaj Khan's enrollment number is listed as 0103AL21376 in his internship report [1] and as 0103AL241376 in the report's title page [2].",
        [p1, p2],
        question="what is the enrolment no. of shahnawaj khan",
    )
    assert score_ok >= 0.25
    assert claims_ok[0].is_supported

    score_bad, claims_bad = scorer.faithfulness(
        "Shahnawaj Khan's enrollment number is listed as 9999ZZ00000 in his report.",
        [p1, p2],
        question="what is the enrolment no. of shahnawaj khan",
    )
    assert score_bad < 0.25
    assert not claims_bad[0].is_supported
