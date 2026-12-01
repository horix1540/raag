"""Unit and integration tests for Confidence-Aware RAG FastAPI endpoints."""

from __future__ import annotations

from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

from api.main import app
from src.confidence import ConfidenceReport, GateAResult, GateBResult
from src.generator import Generation
from src.pipeline import PipelineResult
from src.retriever import RetrievalResult, RetrievedChunk
from src.scorers import ClaimScore


@pytest.fixture
def client():
    return TestClient(app)


def test_root_endpoint(client):
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["service"] == "Confidence-Aware RAG API"
    assert data["version"] == "2.0.0"
    assert "docs_url" in data


def test_health_endpoint(client):
    with patch("src.llm.health_check", return_value=(True, "gemini reachable")):
        response = client.get("/api/health")
        assert response.status_code == 200
        data = response.json()
        assert data["llm_connected"] is True
        assert "status" in data


def test_corpus_status_endpoint(client):
    response = client.get("/api/corpus")
    assert response.status_code == 200
    data = response.json()
    assert "collection_name" in data
    assert "passage_count" in data
    assert isinstance(data["files"], list)


def test_config_get_and_update(client):
    # 1. Get initial config
    res_get = client.get("/api/config")
    assert res_get.status_code == 200
    initial = res_get.json()
    assert "active" in initial
    assert "calibrated_defaults" in initial
    assert initial["calibrated_defaults"]["gate_a_threshold"] == pytest.approx(0.45)

    # 2. Update config threshold
    res_post = client.post("/api/config", json={"gate_a_threshold": 0.55, "top_k": 7})
    assert res_post.status_code == 200
    updated = res_post.json()
    assert updated["active"]["gate_a_threshold"] == pytest.approx(0.55)
    assert updated["active"]["top_k"] == 7

    # 3. Reset to calibrated defaults
    res_reset = client.post("/api/config", json={"reset_to_defaults": True})
    assert res_reset.status_code == 200
    restored = res_reset.json()
    assert restored["active"]["gate_a_threshold"] == pytest.approx(0.45)
    assert restored["active"]["top_k"] == 5


def test_telemetry_runs_and_clear(client):
    response = client.get("/api/runs?limit=50")
    assert response.status_code == 200
    data = response.json()
    assert "scope" in data
    assert "available_scopes" in data
    assert "stats" in data
    assert "runs" in data

    # Test danger zone clear endpoint
    del_res = client.delete("/api/runs")
    assert del_res.status_code == 200
    assert del_res.json()["status"] == "success"


def test_benchmarks_audit_endpoint(client):
    response = client.get("/api/benchmarks/audit")
    assert response.status_code == 200
    data = response.json()
    assert "audit_m5" in data
    assert "calibration" in data
    assert "squad" in data["audit_m5"]
    assert "gate_a" in data["calibration"]


def _dummy_pipeline_result(verdict="answer", composite=0.75):
    chunk = RetrievedChunk(text="RAG has five stages.", source="rag.md", similarity=0.88)
    retrieval = RetrievalResult(query="test query", chunks=[chunk])
    ga = GateAResult(
        score=0.65,
        passed=True,
        rerank_relevancy=0.65,
        top_similarity=0.88,
        mean_similarity=0.88,
        similarity_margin=0.0,
        per_chunk_relevance=[0.65],
        latency_ms=12.0,
    )
    claim = ClaimScore(
        claim="RAG has five stages.",
        best_context_index=0,
        entailment=0.95,
        neutral=0.04,
        contradiction=0.01,
        is_supported=True,
        is_contradicted=False,
        taxonomy_label="supported",
    )
    gb = GateBResult(
        score=0.95,
        passed=True,
        nli_faithfulness=0.95,
        claims=[claim],
        latency_ms=30.0,
    )
    conf = ConfidenceReport(
        gate_a=ga,
        gate_b=gb,
        composite=composite,
        verdict=verdict,
        explanation="Both gates passed.",
    )
    gen = Generation(
        answer="The five stages are retrieval, gating, generation, verification, and decision.",
        prompt_tokens=50,
        completion_tokens=25,
        latency_ms=250.0,
    )
    return PipelineResult(
        question="test query",
        answer=gen.answer,
        displayed_answer=gen.answer,
        retrieval=retrieval,
        generation=gen,
        confidence=conf,
        retrieval_ms=15.0,
        total_ms=307.0,
        row_id=1,
        meta={"arm": "guarded"},
    )


def test_query_synchronous_guarded(client):
    dummy = _dummy_pipeline_result()
    with patch("src.pipeline.answer_question", return_value=dummy):
        res = client.post(
            "/api/query",
            json={
                "question": "What are the five stages of a standard RAG pipeline?",
                "arm": "guarded",
                "persist": False,
            },
        )
        assert res.status_code == 200
        data = res.json()
        assert data["question"] == "What are the five stages of a standard RAG pipeline?"
        assert data["verdict"] == "answer"
        assert data["confidence"]["gate_a"]["passed"] is True
        assert data["confidence"]["gate_b"]["passed"] is True
        assert len(data["confidence"]["gate_b"]["claims"]) == 1
        assert len(data["retrieval"]["chunks"]) == 1


def test_query_synchronous_side_by_side(client):
    dummy_guarded = _dummy_pipeline_result(verdict="answer", composite=0.8)
    dummy_base = _dummy_pipeline_result(verdict="answer", composite=0.8)
    with patch("src.pipeline.answer_question", side_effect=[dummy_guarded, dummy_base]):
        res = client.post(
            "/api/query",
            json={
                "question": "Compare guarded and baseline",
                "arm": "side_by_side",
                "persist": False,
            },
        )
        assert res.status_code == 200
        data = res.json()
        assert data["arm"] == "side_by_side"
        assert "guarded" in data
        assert "baseline" in data


def test_query_stream_sse_get(client):
    dummy = _dummy_pipeline_result()
    with (
        patch("src.retriever.retrieve", return_value=dummy.retrieval),
        patch("src.generator.generate", return_value=dummy.generation),
        patch("src.confidence.ConfidenceEvaluator.gate_a", return_value=dummy.confidence.gate_a),
        patch("src.confidence.ConfidenceEvaluator.gate_b", return_value=dummy.confidence.gate_b),
        patch("src.confidence.ConfidenceEvaluator.decide", return_value=dummy.confidence),
    ):
        res = client.get("/api/query/stream?question=What+is+RAG%3F&arm=guarded&persist=false")
        assert res.status_code == 200
        assert "text/event-stream" in res.headers["content-type"]
        text = res.text
        assert "event: stage_start" in text
        assert "event: stage_done" in text
        assert "event: pipeline_finished" in text
