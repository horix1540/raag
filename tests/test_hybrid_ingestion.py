"""Tests for PDF ingestion, hybrid BM25 + dense retrieval, Gate A abstention, and conflicting IDs."""

from __future__ import annotations

import shutil
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest

from src.confidence import ConfidenceEvaluator
from src.config import ConfidenceConfig
from src.generator import SYSTEM_PROMPT
from src.ingest import build_index_with_report, chunk_documents
from src.pipeline import answer_question
from src.retriever import RetrievalResult, RetrievedChunk, retrieve


def _make_minimal_pdf(path: Path, text: str) -> None:
    """Write a minimal single-page uncompressed PDF containing ``text``."""
    safe = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    stream = f"BT /F1 12 Tf 72 720 Td ({safe}) Tj ET".encode("latin-1")
    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream)} >> stream\n".encode("latin-1") + stream + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]
    buf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objs:
        offsets.append(len(buf))
        buf.extend(obj)
    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    buf.extend(
        f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    )
    path.write_bytes(bytes(buf))


class _FakeCol:
    def __init__(self, docs: list[str], metas: list[dict], sims: list[float]):
        self._docs = docs
        self._metas = metas
        self._sims = sims

    def count(self) -> int:
        return len(self._docs)

    def get(self, include=None):  # noqa: ARG002
        return {"documents": self._docs, "metadatas": self._metas}


class _FakeStore:
    def __init__(self, docs: list[str], metas: list[dict], sims: list[float]):
        self._collection = _FakeCol(docs, metas, sims)
        self._docs = docs
        self._metas = metas
        self._sims = sims

    def similarity_search_with_score(self, query: str, k: int = 5):  # noqa: ARG002
        ranked = sorted(
            range(len(self._docs)),
            key=lambda i: self._sims[i],
            reverse=True,
        )[:k]
        return [
            (SimpleNamespace(page_content=self._docs[i], metadata=self._metas[i]), 1.0 - self._sims[i])
            for i in ranked
        ]


def test_pdf_fixture_ingest_and_name_retrieval(tmp_path):
    """(a) Ingest a small PDF fixture and assert chunks carry metadata and are retrievable by name."""
    pdf_path = tmp_path / "Internship_Report_fixture.pdf"
    _make_minimal_pdf(
        pdf_path,
        "Acknowledgement: I, Shahnawaj Khan (Enrollment No. 0103AL21376), completed this internship report.",
    )
    raw_dir = tmp_path / "raw"
    raw_dir.mkdir()
    shutil.copy(pdf_path, raw_dir / pdf_path.name)

    from langchain_core.documents import Document
    from src.ingest import _load_one

    loaded = _load_one(raw_dir / pdf_path.name)
    assert len(loaded) == 1
    assert "Shahnawaj Khan" in loaded[0].page_content
    assert loaded[0].metadata["page"] == 1

    chunks = chunk_documents(loaded)
    assert chunks[0].page_content.startswith("Source: Internship_Report_fixture.pdf | Page: 1\n")

    # Verify build_index_with_report tracks file, pages, and chunks without error
    store, report = build_index_with_report(raw_dir, reset=False, collection="test_pdf_fixture")
    assert report.total_pages == 1
    assert report.total_chunks >= 1
    assert not report.errors

    # Retrieve by name (rerank=False keeps this fast and model-free for cross-encoder)
    res = retrieve("Shahnawaj Khan", top_k=3, store=store, rerank=False)
    assert any("Shahnawaj Khan" in c.text for c in res.chunks)


def test_hybrid_retrieval_ranks_enrollment_in_top_3():
    """(b) Hybrid BM25 + RRF ranks a chunk with 'Enrollment No.' in top 3 even when dense scores prefer distractors."""
    docs = [
        "Source: Shahnawaj_Khan_Resume.pdf | Page: 1\nContact information, professional summary, technical skills: Next.js, Python.",
        "Source: Internship_Report.pdf | Page: 6\nProposed solution uses student portals for admission and seat booking.",
        "Source: Internship_Report.pdf | Page: 13\nStudentAttendance table stores daily attendance records.",
        "Source: Internship_Report.pdf | Page: 14\nPlan pricing helper displays plan duration.",
        "Source: Internship_Report.pdf | Page: 15\nAdmin dashboard shows branch analytics.",
        "Source: Internship_Report.pdf | Page: 16\nFee payment gateway integration details.",
        "Source: Internship_Report.pdf | Page: 17\nRole-based access control for admin and staff.",
        "Source: Internship_Report.pdf | Page: 18\nAudit logs record collection changes.",
        "Source: Internship_Report.pdf | Page: 19\nDeployment architecture on PostgreSQL.",
        "Source: Internship_Report.pdf | Page: 20\nFuture scope includes mobile PWA.",
        "Source: Internship_Report.pdf | Page: 3\nAcknowledgement: I, Shahnawaj Khan (Enrollment No. 0103AL21376), convey my sincere gratitude.",
    ]
    metas = [{"source": "doc.pdf", "page": i + 1} for i in range(len(docs))]
    # Deliberately give the Enrollment chunk a terrible dense similarity (0.05)
    sims = [0.55, 0.52, 0.50, 0.49, 0.48, 0.47, 0.46, 0.45, 0.44, 0.43, 0.05]
    store = _FakeStore(docs, metas, sims)

    res = retrieve("what is enrollment no. of shahnawaj", top_k=5, store=store, rerank=False)
    top3_texts = [c.text for c in res.chunks[:3]]
    assert any("Enrollment No. 0103AL21376" in t for t in top3_texts)


def test_unanswerable_query_still_abstains_at_gate_a():
    """(c) An unanswerable query ('who won the 2030 world cup') must still abstain at Gate A."""
    fake_ret = RetrievalResult(
        query="who won the 2030 world cup",
        chunks=[
            RetrievedChunk(text="Source: notes.md\nRAG has five stages.", source="notes.md", similarity=0.12, rerank_score=0.0005),
            RetrievedChunk(text="Source: report.pdf | Page: 1\nLibrary seat booking.", source="report.pdf", similarity=0.10, rerank_score=0.0002),
        ],
    )
    ev = ConfidenceEvaluator(ConfidenceConfig())
    ga = ev.gate_a(fake_ret)
    assert not ga.passed
    rep = ev.decide(ga, None)
    assert rep.verdict == "abstain_no_context"
    assert rep.generation_skipped


def test_conflicting_values_in_context_reports_both():
    """(d) System prompt and pipeline preserve and report both conflicting values when present."""
    assert "conflicting or differing values" in SYSTEM_PROMPT.lower()
    assert "mention all values" in SYSTEM_PROMPT.lower()

    contexts = [
        "Source: Internship_Report.pdf | Page: 1\nSubmitted by Shahnawaj Khan [0103AL241376].",
        "Source: Internship_Report.pdf | Page: 3\nAcknowledgement: I, Shahnawaj Khan (Enrollment No. 0103AL21376).",
    ]
    fake_ret = RetrievalResult(
        query="what is enrollment no. of shahnawaj",
        chunks=[
            RetrievedChunk(text=contexts[0], source="Internship_Report.pdf", similarity=0.60, rerank_score=0.85, metadata={"page": 1}),
            RetrievedChunk(text=contexts[1], source="Internship_Report.pdf", similarity=0.58, rerank_score=0.82, metadata={"page": 3}),
        ],
    )
    dual_answer = (
        "The document lists two enrollment numbers for Shahnawaj Khan: "
        "0103AL241376 on the cover page [1] and 0103AL21376 in the acknowledgement [2]."
    )

    from src.generator import Generation
    from src.scorers import ClaimScore

    fake_gen = Generation(answer=dual_answer, self_reported_insufficient=False, latency_ms=10.0, prompt_chars=100)
    fake_claims = [
        ClaimScore(
            claim="The document lists two enrollment numbers for Shahnawaj Khan: 0103AL241376 on the cover page and 0103AL21376 in the acknowledgement.",
            entailment=0.85,
            neutral=0.14,
            contradiction=0.01,
            best_context_index=0,
            is_conflict=False,
        )
    ]

    with (
        patch("src.pipeline.retrieve", return_value=fake_ret),
        patch("src.pipeline.generate", return_value=fake_gen),
        patch("src.scorers.NLIScorer.faithfulness", return_value=(0.85, fake_claims)),
    ):
        res = answer_question("what is enrollment no. of shahnawaj", persist=False)

    assert not res.confidence.abstained
    assert "0103AL241376" in res.displayed_answer
    assert "0103AL21376" in res.displayed_answer


def test_query_spelling_and_abbreviation_normalization():
    """Normalize 'enrolment' -> 'enrollment' and 'no.' -> 'number' for retrieval & reranking."""
    from src.retriever import normalize_for_bm25, normalize_query

    norm = normalize_query("what is the enrolment no. of shahnawaj khan")
    assert norm == "what is the enrollment number of shahnawaj khan"
    toks = normalize_for_bm25("what is the enrolment no. of shahnawaj khan")
    assert "enrollment" in toks
    assert "number" in toks
