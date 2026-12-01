"""FastAPI route handlers for Confidence-Aware RAG API endpoints."""

from __future__ import annotations

import shutil

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi.responses import StreamingResponse

from api.schemas import (
    CorpusStatusResponse,
    ExecutionArm,
    HealthResponse,
    NliHypothesis,
    NliPremise,
    Provider,
    QueryRequest,
    RunsResponse,
    SystemConfigResponse,
    UpdateConfigRequest,
    VerifierScorer,
)
from api.service import (
    clear_runs_telemetry,
    execute_query,
    explain_verdict,
    get_benchmark_audit_data,
    get_corpus_status,
    get_health,
    get_runs_telemetry,
    get_system_config,
    reset_corpus,
    stream_pipeline_stages,
    update_system_config,
)
from src.config import RAW_DIR

router = APIRouter(prefix="/api", tags=["pipeline"])


# --- Query Endpoints ---------------------------------------------------------

@router.post("/query", summary="Execute synchronous RAG query")
async def run_query(request: QueryRequest):
    """Execute a single query or side-by-side comparison across pipeline arms."""
    try:
        return execute_query(request)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Pipeline execution failed: {exc}") from exc


@router.post("/explain", summary="Generate plain-English verdict explanation (F1)")
async def explain_query_verdict(payload: dict):
    """Generate on-demand plain-English explanation for why a verdict was reached."""
    return explain_verdict(
        verdict=payload.get("verdict", "answer"),
        composite=float(payload.get("composite", 0.0)),
        gate_a_score=float(payload.get("gate_a_score", 0.0)),
        gate_b_score=payload.get("gate_b_score"),
        claims=payload.get("claims", []),
    )


@router.get("/query/stream", summary="Stream pipeline stages via SSE (GET)")
async def stream_query_get(
    question: str = Query(..., description="Query question"),
    arm: ExecutionArm = Query("guarded", description="Pipeline arm"),
    provider: Provider | None = Query(None, description="LLM provider override"),
    scorer: VerifierScorer | None = Query(None, description="Scorer override"),
    nli_premise: NliPremise | None = Query(None, description="NLI premise mode override"),
    nli_hypothesis: NliHypothesis | None = Query(None, description="NLI hypothesis mode override"),
    gate_a_threshold: float | None = Query(None, description="Gate A threshold override"),
    gate_b_threshold: float | None = Query(None, description="Gate B threshold override"),
    composite_threshold: float | None = Query(None, description="Composite threshold override"),
    top_k: int | None = Query(None, description="Top-k retrieval override"),
    collection: str | None = Query(None, description="ChromaDB collection override"),
    persist: bool = Query(True, description="Persist to SQLite"),
    run_tag: str | None = Query(None, description="Run tag"),
):
    """Stream pipeline stages step-by-step with real-time SSE latencies."""
    req = QueryRequest(
        question=question,
        arm=arm,
        provider=provider,
        scorer=scorer,
        nli_premise=nli_premise,
        nli_hypothesis=nli_hypothesis,
        gate_a_threshold=gate_a_threshold,
        gate_b_threshold=gate_b_threshold,
        composite_threshold=composite_threshold,
        top_k=top_k,
        collection=collection,
        persist=persist,
        run_tag=run_tag,
    )
    return StreamingResponse(
        stream_pipeline_stages(req),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


@router.post("/query/stream", summary="Stream pipeline stages via SSE (POST)")
async def stream_query_post(request: QueryRequest):
    """Stream pipeline stages with request body via SSE."""
    return StreamingResponse(
        stream_pipeline_stages(request),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )


# --- System Health & Diagnostics ---------------------------------------------

@router.get("/health", response_model=HealthResponse, summary="System health check")
async def health_check():
    """Verify LLM provider connectivity and ChromaDB status."""
    return get_health()


# --- Corpus & Indexing -------------------------------------------------------

@router.get("/corpus", response_model=CorpusStatusResponse, summary="Get corpus status")
async def corpus_status():
    """Return indexed passage counts and raw staged documents."""
    return get_corpus_status()


@router.post("/corpus/upload", response_model=CorpusStatusResponse, summary="Upload documents and reindex")
async def upload_documents(files: list[UploadFile] = File(...)):
    """Upload documents (.pdf, .docx, .md, .txt) to data/raw/ and rebuild vector index."""
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    for f in files:
        target = RAW_DIR / f.filename
        with target.open("wb") as buffer:
            shutil.copyfileobj(f.file, buffer)

    return reset_corpus()


@router.post("/corpus/reset", response_model=CorpusStatusResponse, summary="Reset vector index")
async def corpus_reset():
    """Rebuild ChromaDB vector index from data/raw/."""
    return reset_corpus()


# --- Configuration & Thresholds ----------------------------------------------

@router.get("/config", response_model=SystemConfigResponse, summary="Get runtime and calibrated config")
async def get_config():
    """Get active runtime config and calibrated reference defaults."""
    return get_system_config()


@router.post("/config", response_model=SystemConfigResponse, summary="Update runtime config")
async def update_config(request: UpdateConfigRequest):
    """Update runtime gate thresholds or reset to calibrated baseline defaults."""
    return update_system_config(request)


# --- Telemetry & Audit Runs --------------------------------------------------

@router.get("/runs", response_model=RunsResponse, summary="Get telemetry runs")
async def get_runs(
    scope: str = Query("Interactive Studio Queries", description="Telemetry stream or benchmark tag"),
    limit: int = Query(500, ge=1, le=5000, description="Max query records to return"),
):
    """Get logged query runs and aggregated statistics from SQLite."""
    return get_runs_telemetry(scope=scope, limit=limit)


@router.delete("/runs", summary="Clear telemetry database")
async def clear_runs():
    """Purge all telemetry records from SQLite (Danger Zone action)."""
    clear_runs_telemetry()
    return {"status": "success", "message": "Telemetry database cleared successfully"}


# --- Benchmarks & Evaluation Audit -------------------------------------------

@router.get("/benchmarks/audit", summary="Get M1–M5 benchmark audit data")
async def get_benchmarks():
    """Get audited SQuAD 2.0 and HotpotQA evaluation reports."""
    return get_benchmark_audit_data()
