"""Serializers to convert src dataclasses into API models and dicts."""

from __future__ import annotations

from typing import Any

from src.confidence import ConfidenceReport, GateAResult, GateBResult
from src.pipeline import PipelineResult
from src.retriever import RetrievalResult


def gate_a_to_dict(ga: GateAResult) -> dict[str, Any]:
    return {
        "score": round(ga.score, 4),
        "passed": bool(ga.passed),
        "rerank_relevancy": round(ga.rerank_relevancy, 4),
        "top_similarity": round(ga.top_similarity, 4),
        "mean_similarity": round(ga.mean_similarity, 4),
        "similarity_margin": round(ga.similarity_margin, 4),
        "per_chunk_relevance": [round(v, 4) for v in ga.per_chunk_relevance],
        "llm_relevancy": round(ga.llm_relevancy, 4) if ga.llm_relevancy is not None else None,
        "llm_reason": ga.llm_reason or "",
        "latency_ms": round(ga.latency_ms, 2),
    }


def gate_b_to_dict(gb: GateBResult | None) -> dict[str, Any] | None:
    if gb is None:
        return None
    claims = []
    for c in gb.claims:
        claims.append(
            {
                "claim": c.claim,
                "best_context_index": c.best_context_index,
                "best_premise_text": getattr(c, "best_premise_text", "") or "",
                "premise_type": getattr(c, "premise_type", "passage") or "passage",
                "entailment": round(c.entailment, 4),
                "neutral": round(c.neutral, 4),
                "contradiction": round(c.contradiction, 4),
                "is_supported": bool(c.is_supported),
                "is_contradicted": bool(c.is_contradicted),
                "taxonomy_label": c.taxonomy_label,
            }
        )
    return {
        "score": round(gb.score, 4),
        "passed": bool(gb.passed),
        "nli_faithfulness": round(gb.nli_faithfulness, 4),
        "claims": claims,
        "llm_faithfulness": round(gb.llm_faithfulness, 4) if gb.llm_faithfulness is not None else None,
        "llm_reason": gb.llm_reason or "",
        "latency_ms": round(gb.latency_ms, 2),
        "taxonomy_counts": gb.taxonomy_counts,
    }


def confidence_report_to_dict(cr: ConfidenceReport) -> dict[str, Any]:
    return {
        "gate_a": gate_a_to_dict(cr.gate_a),
        "gate_b": gate_b_to_dict(cr.gate_b),
        "composite": round(cr.composite, 4),
        "verdict": cr.verdict,
        "explanation": cr.explanation,
        "abstained": bool(cr.abstained),
        "generation_skipped": bool(cr.generation_skipped),
    }


def retrieval_to_dict(ret: RetrievalResult, per_chunk_relevance: list[float] | None = None) -> dict[str, Any]:
    chunks = []
    rel_list = per_chunk_relevance or []
    for i, c in enumerate(ret.chunks):
        rerank = rel_list[i] if i < len(rel_list) else None
        chunks.append(
            {
                "text": c.text,
                "source": c.source,
                "similarity": round(c.similarity, 4),
                "rerank_relevance": round(rerank, 4) if rerank is not None else None,
                "chunk_index": c.metadata.get("chunk_index"),
                "metadata": dict(c.metadata),
            }
        )
    return {
        "query": ret.query,
        "chunks": chunks,
        "top_similarity": round(ret.top_similarity, 4),
        "mean_similarity": round(ret.mean_similarity, 4),
        "similarity_margin": round(ret.similarity_margin, 4),
    }


def pipeline_result_to_dict(res: PipelineResult) -> dict[str, Any]:
    gen_dict = None
    if res.generation:
        gen_dict = {
            "answer": res.generation.answer,
            "prompt_tokens": getattr(res.generation, "prompt_tokens", 0),
            "completion_tokens": getattr(res.generation, "completion_tokens", 0),
            "prompt_chars": getattr(res.generation, "prompt_chars", 0),
            "latency_ms": round(res.generation.latency_ms, 2),
            "self_reported_insufficient": bool(res.generation.self_reported_insufficient),
        }

    per_chunk = res.confidence.gate_a.per_chunk_relevance if res.confidence.gate_a else []
    return {
        "question": res.question,
        "answer": res.answer,
        "displayed_answer": res.displayed_answer,
        "verdict": res.verdict,
        "sources": res.sources,
        "retrieval": retrieval_to_dict(res.retrieval, per_chunk),
        "generation": gen_dict,
        "confidence": confidence_report_to_dict(res.confidence),
        "retrieval_ms": round(res.retrieval_ms, 2),
        "total_ms": round(res.total_ms, 2),
        "row_id": res.row_id,
        "meta": dict(res.meta),
    }
