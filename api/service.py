"""Service layer orchestrating the Confidence-Aware RAG pipeline for the API.

Wraps existing audited modules in src/ without changing their behavior.
Provides real-time SSE streaming of pipeline stages and telemetry management.
"""

from __future__ import annotations

import asyncio
import json
import logging
import threading
import time
from collections.abc import AsyncGenerator
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any

from api.schemas import (
    CorpusFileModel,
    CorpusFilePreviewResponse,
    CorpusStatusResponse,
    HealthResponse,
    QueryRequest,
    RunsResponse,
    RunSummaryStats,
    SystemConfigResponse,
    ThresholdConfig,
    UpdateConfigRequest,
)
from api.serializers import pipeline_result_to_dict
from src.confidence import ConfidenceReport, get_evaluator
from src.config import CHROMA_DIR, RAW_DIR, REPORTS_DIR, ConfidenceConfig, settings
from src.generator import generate, generate_unguarded
from src.pipeline import _finalise, answer_question
from src.retriever import get_store, retrieve
from src.store import clear as clear_db
from src.store import connect, init_db, load_dataframe, summary_stats

log = logging.getLogger(__name__)

# Serialize vector-store & embedding initialisation so concurrent API startup
# requests never race on lazy torch / HuggingFace / Chroma singleton creation.
_store_lock = threading.Lock()

# Calibrated baseline defaults
_fresh_conf = ConfidenceConfig()
CALIBRATED_DEFAULTS = ThresholdConfig(
    gate_a_threshold=_fresh_conf.gate_a_threshold,
    gate_b_threshold=_fresh_conf.gate_b_threshold,
    composite_threshold=_fresh_conf.composite_threshold,
    weights=list(_fresh_conf.weights),
    contradiction_cap=_fresh_conf.contradiction_cap,
    contradiction_margin=_fresh_conf.contradiction_margin,
    top_k=settings.retrieval.top_k,
    nli_premise=_fresh_conf.nli_premise,
    nli_hypothesis=_fresh_conf.nli_hypothesis,
)


@contextmanager
def apply_config_override(req: QueryRequest):
    """Context manager to safely apply per-request configuration overrides."""
    old_provider = settings.llm.provider
    old_scorer = settings.confidence.scorer
    old_premise = settings.confidence.nli_premise
    old_hyp = settings.confidence.nli_hypothesis
    old_ga = settings.confidence.gate_a_threshold
    old_gb = settings.confidence.gate_b_threshold
    old_comp = settings.confidence.composite_threshold
    old_topk = settings.retrieval.top_k

    try:
        if req.provider is not None:
            settings.llm.provider = req.provider  # type: ignore[assignment]
        if req.scorer is not None:
            settings.confidence.scorer = req.scorer  # type: ignore[assignment]
        if req.nli_premise is not None:
            settings.confidence.nli_premise = req.nli_premise
        if req.nli_hypothesis is not None:
            settings.confidence.nli_hypothesis = req.nli_hypothesis
        if req.gate_a_threshold is not None:
            settings.confidence.gate_a_threshold = req.gate_a_threshold
        if req.gate_b_threshold is not None:
            settings.confidence.gate_b_threshold = req.gate_b_threshold
        if req.composite_threshold is not None:
            settings.confidence.composite_threshold = req.composite_threshold
        if req.top_k is not None:
            settings.retrieval.top_k = req.top_k
        yield
    finally:
        settings.llm.provider = old_provider
        settings.confidence.scorer = old_scorer
        settings.confidence.nli_premise = old_premise
        settings.confidence.nli_hypothesis = old_hyp
        settings.confidence.gate_a_threshold = old_ga
        settings.confidence.gate_b_threshold = old_gb
        settings.confidence.composite_threshold = old_comp
        settings.retrieval.top_k = old_topk


def execute_query(req: QueryRequest) -> dict[str, Any]:
    """Execute synchronous pipeline run (single or side-by-side)."""
    with apply_config_override(req):
        if req.arm == "side_by_side":
            guarded_res = answer_question(
                req.question,
                top_k=req.top_k,
                collection=req.collection,
                persist=req.persist,
                run_tag=req.run_tag,
                baseline=False,
                prompt_only=False,
            )
            base_res = answer_question(
                req.question,
                top_k=req.top_k,
                collection=req.collection,
                persist=req.persist,
                run_tag=req.run_tag,
                baseline=True,
                prompt_only=False,
            )
            return {
                "arm": "side_by_side",
                "guarded": pipeline_result_to_dict(guarded_res),
                "baseline": pipeline_result_to_dict(base_res),
            }

        is_baseline = req.arm == "baseline"
        is_prompt_only = req.arm == "prompt_only"
        res = answer_question(
            req.question,
            top_k=req.top_k,
            collection=req.collection,
            persist=req.persist,
            run_tag=req.run_tag,
            baseline=is_baseline,
            prompt_only=is_prompt_only,
        )
        return pipeline_result_to_dict(res)


async def stream_pipeline_stages(req: QueryRequest) -> AsyncGenerator[str, None]:
    """Execute pipeline while emitting real-time Server-Sent Events (SSE) for each stage."""
    loop = asyncio.get_event_loop()

    def format_sse(event_type: str, payload: dict[str, Any]) -> str:
        return f"event: {event_type}\ndata: {json.dumps(payload)}\n\n"

    with apply_config_override(req):
        t_pipeline_start = time.perf_counter()
        cfg = settings.confidence
        evaluator = get_evaluator()
        arm_name = req.arm
        meta: dict[str, Any] = {"arm": arm_name}
        if req.run_tag:
            meta["run_tag"] = req.run_tag

        # Stage 1: Retrieve
        yield format_sse(
            "stage_start",
            {
                "stage": "retrieve",
                "status": "running",
                "message": "Retrieving top-k passages via MiniLM bi-encoder...",
            },
        )
        await asyncio.sleep(0.01)

        t_r0 = time.perf_counter()
        retrieval = await loop.run_in_executor(
            None,
            lambda: retrieve(req.question, top_k=req.top_k, collection=req.collection),
        )
        retrieval_ms = (time.perf_counter() - t_r0) * 1000

        yield format_sse(
            "stage_done",
            {
                "stage": "retrieve",
                "status": "completed",
                "latency_ms": round(retrieval_ms, 1),
                "chunks_count": len(retrieval.chunks),
                "top_similarity": round(retrieval.top_similarity, 3),
            },
        )
        await asyncio.sleep(0.01)

        # Baseline Arm path
        if req.arm == "baseline":
            # Generate (unguarded)
            yield format_sse(
                "stage_start",
                {"stage": "generate", "status": "running", "message": "Generating unguarded answer..."},
            )
            t_g0 = time.perf_counter()
            gen = await loop.run_in_executor(
                None, lambda: generate_unguarded(req.question, retrieval.contexts)
            )
            gen_ms = (time.perf_counter() - t_g0) * 1000
            yield format_sse(
                "stage_done",
                {"stage": "generate", "status": "completed", "latency_ms": round(gen_ms, 1)},
            )
            await asyncio.sleep(0.01)

            # Gate A (measured but unforced)
            yield format_sse("stage_start", {"stage": "gate_a", "status": "running", "message": "Evaluating Gate A reranker..."})
            gate_a = await loop.run_in_executor(None, lambda: evaluator.gate_a(retrieval))
            yield format_sse(
                "stage_done",
                {
                    "stage": "gate_a",
                    "status": "completed" if gate_a.passed else "failed",
                    "score": round(gate_a.score, 3),
                    "passed": gate_a.passed,
                    "latency_ms": round(gate_a.latency_ms, 1),
                },
            )
            await asyncio.sleep(0.01)

            # Gate B (measured but unforced)
            yield format_sse("stage_start", {"stage": "gate_b", "status": "running", "message": "Evaluating Gate B DeBERTa NLI..."})
            gate_b = await loop.run_in_executor(
                None, lambda: evaluator.gate_b(req.question, gen.answer, retrieval.contexts)
            )
            yield format_sse(
                "stage_done",
                {
                    "stage": "gate_b",
                    "status": "completed" if gate_b.passed else "failed",
                    "score": round(gate_b.score, 3),
                    "passed": gate_b.passed,
                    "latency_ms": round(gate_b.latency_ms, 1),
                },
            )
            await asyncio.sleep(0.01)

            composite = evaluator.combine(gate_a, gate_b)
            report = ConfidenceReport(
                gate_a=gate_a,
                gate_b=gate_b,
                composite=composite,
                verdict="answer",
                explanation="Baseline arm: gates measured but not enforced.",
            )
            yield format_sse(
                "stage_done",
                {
                    "stage": "decide",
                    "status": "completed",
                    "verdict": "answer",
                    "composite": round(composite, 3),
                },
            )

            res = _finalise(
                req.question,
                gen.answer,
                gen.answer,
                retrieval,
                gen,
                report,
                retrieval_ms,
                t_pipeline_start,
                req.persist,
                req.run_tag,
                meta,
            )
            yield format_sse("pipeline_finished", {"result": pipeline_result_to_dict(res)})
            return

        # Prompt-Only Arm path
        if req.arm == "prompt_only":
            yield format_sse("stage_start", {"stage": "generate", "status": "running", "message": "Generating prompt-constrained answer..."})
            t_g0 = time.perf_counter()
            gen = await loop.run_in_executor(
                None, lambda: generate(req.question, retrieval.contexts)
            )
            gen_ms = (time.perf_counter() - t_g0) * 1000
            yield format_sse("stage_done", {"stage": "generate", "status": "completed", "latency_ms": round(gen_ms, 1)})
            await asyncio.sleep(0.01)

            yield format_sse("stage_start", {"stage": "gate_a", "status": "running", "message": "Evaluating Gate A reranker..."})
            gate_a = await loop.run_in_executor(None, lambda: evaluator.gate_a(retrieval))
            yield format_sse(
                "stage_done",
                {
                    "stage": "gate_a",
                    "status": "completed" if gate_a.passed else "failed",
                    "score": round(gate_a.score, 3),
                    "passed": gate_a.passed,
                    "latency_ms": round(gate_a.latency_ms, 1),
                },
            )
            await asyncio.sleep(0.01)

            if gen.self_reported_insufficient:
                report = evaluator.decide(gate_a, None)
                report.verdict = "abstain_no_context"
                report.explanation = "Prompt-only arm: generator self-refused (INSUFFICIENT_CONTEXT)."
                yield format_sse("stage_skipped", {"stage": "gate_b", "status": "skipped", "message": "Generator self-refused"})
                yield format_sse("stage_done", {"stage": "decide", "status": "completed", "verdict": "abstain_no_context", "composite": round(gate_a.score, 3)})
                res = _finalise(
                    req.question,
                    gen.answer,
                    cfg.abstain_message,
                    retrieval,
                    gen,
                    report,
                    retrieval_ms,
                    t_pipeline_start,
                    req.persist,
                    req.run_tag,
                    {**meta, "self_abstain": True},
                )
                yield format_sse("pipeline_finished", {"result": pipeline_result_to_dict(res)})
                return

            yield format_sse("stage_start", {"stage": "gate_b", "status": "running", "message": "Evaluating Gate B DeBERTa NLI..."})
            gate_b = await loop.run_in_executor(
                None, lambda: evaluator.gate_b(req.question, gen.answer, retrieval.contexts)
            )
            yield format_sse("stage_done", {"stage": "gate_b", "status": "completed" if gate_b.passed else "failed", "score": round(gate_b.score, 3), "passed": gate_b.passed, "latency_ms": round(gate_b.latency_ms, 1)})
            await asyncio.sleep(0.01)

            composite = evaluator.combine(gate_a, gate_b)
            report = ConfidenceReport(
                gate_a=gate_a,
                gate_b=gate_b,
                composite=composite,
                verdict="answer",
                explanation="Prompt-only arm: abstention prompt active; gates measured but not enforced.",
            )
            yield format_sse("stage_done", {"stage": "decide", "status": "completed", "verdict": "answer", "composite": round(composite, 3)})

            res = _finalise(
                req.question,
                gen.answer,
                gen.answer,
                retrieval,
                gen,
                report,
                retrieval_ms,
                t_pipeline_start,
                req.persist,
                req.run_tag,
                meta,
            )
            yield format_sse("pipeline_finished", {"result": pipeline_result_to_dict(res)})
            return

        # Guarded (2-Gate Safety) Arm path (Default)
        # Stage 2: Gate A
        yield format_sse(
            "stage_start",
            {
                "stage": "gate_a",
                "status": "running",
                "message": f"Evaluating Gate A cross-encoder relevance (threshold ≥ {cfg.gate_a_threshold:.2f})...",
            },
        )
        await asyncio.sleep(0.01)

        gate_a = await loop.run_in_executor(None, lambda: evaluator.gate_a(retrieval))
        yield format_sse(
            "stage_done",
            {
                "stage": "gate_a",
                "status": "completed" if gate_a.passed else "failed",
                "score": round(gate_a.score, 3),
                "passed": gate_a.passed,
                "latency_ms": round(gate_a.latency_ms, 1),
            },
        )
        await asyncio.sleep(0.01)

        if not gate_a.passed:
            yield format_sse(
                "stage_skipped",
                {
                    "stage": "generate",
                    "status": "skipped",
                    "message": f"Gate A failed ({gate_a.score:.3f} < {cfg.gate_a_threshold:.2f}); LLM skipped (0 tokens spent).",
                },
            )
            yield format_sse(
                "stage_skipped",
                {
                    "stage": "gate_b",
                    "status": "skipped",
                    "message": "Gate B skipped because no answer was generated.",
                },
            )
            report = evaluator.decide(gate_a, None)
            yield format_sse(
                "stage_done",
                {
                    "stage": "decide",
                    "status": "completed",
                    "verdict": report.verdict,
                    "composite": round(report.composite, 3),
                    "explanation": report.explanation,
                },
            )
            res = _finalise(
                req.question,
                "",
                cfg.abstain_message,
                retrieval,
                None,
                report,
                retrieval_ms,
                t_pipeline_start,
                req.persist,
                req.run_tag,
                meta,
            )
            yield format_sse("pipeline_finished", {"result": pipeline_result_to_dict(res)})
            return

        # Stage 3: Generate
        yield format_sse(
            "stage_start",
            {
                "stage": "generate",
                "status": "running",
                "message": f"Generating answer via {settings.llm.provider}:{settings.llm.generator_model}...",
            },
        )
        await asyncio.sleep(0.01)

        t_g0 = time.perf_counter()
        gen = await loop.run_in_executor(
            None, lambda: generate(req.question, retrieval.contexts)
        )
        gen_ms = (time.perf_counter() - t_g0) * 1000

        yield format_sse(
            "stage_done",
            {
                "stage": "generate",
                "status": "completed",
                "latency_ms": round(gen_ms, 1),
                "prompt_tokens": getattr(gen, "prompt_tokens", 0),
                "completion_tokens": getattr(gen, "completion_tokens", 0),
                "prompt_chars": getattr(gen, "prompt_chars", 0),
            },
        )
        await asyncio.sleep(0.01)

        if gen.self_reported_insufficient:
            yield format_sse(
                "stage_skipped",
                {
                    "stage": "gate_b",
                    "status": "skipped",
                    "message": "Generator reported INSUFFICIENT_CONTEXT; Gate B skipped.",
                },
            )
            report = evaluator.decide(gate_a, None)
            report.verdict = "abstain_no_context"
            report.explanation = "Gate A passed but the generator itself reported insufficient context."
            yield format_sse(
                "stage_done",
                {
                    "stage": "decide",
                    "status": "completed",
                    "verdict": "abstain_no_context",
                    "composite": round(report.composite, 3),
                },
            )
            res = _finalise(
                req.question,
                gen.answer,
                cfg.abstain_message,
                retrieval,
                gen,
                report,
                retrieval_ms,
                t_pipeline_start,
                req.persist,
                req.run_tag,
                {**meta, "self_abstain": True},
            )
            yield format_sse("pipeline_finished", {"result": pipeline_result_to_dict(res)})
            return

        # Stage 4: Gate B
        yield format_sse(
            "stage_start",
            {
                "stage": "gate_b",
                "status": "running",
                "message": f"Evaluating Gate B DeBERTa NLI claim entailment (premise='{cfg.nli_premise}')...",
            },
        )
        await asyncio.sleep(0.01)

        gate_b = await loop.run_in_executor(
            None, lambda: evaluator.gate_b(req.question, gen.answer, retrieval.contexts)
        )

        gb_status = "completed" if gate_b.passed else "failed"
        yield format_sse(
            "stage_done",
            {
                "stage": "gate_b",
                "status": gb_status,
                "score": round(gate_b.score, 3),
                "passed": gate_b.passed,
                "latency_ms": round(gate_b.latency_ms, 1),
                "claims_count": len(gate_b.claims),
                "conflicts_count": len(gate_b.conflicts),
                "baseless_count": len(gate_b.baseless),
            },
        )
        await asyncio.sleep(0.01)

        # Stage 5: Decide
        yield format_sse(
            "stage_start",
            {
                "stage": "decide",
                "status": "running",
                "message": "Computing weighted harmonic mean composite confidence...",
            },
        )
        await asyncio.sleep(0.01)

        report = evaluator.decide(gate_a, gate_b)
        yield format_sse(
            "stage_done",
            {
                "stage": "decide",
                "status": "completed",
                "verdict": report.verdict,
                "composite": round(report.composite, 3),
                "explanation": report.explanation,
            },
        )
        await asyncio.sleep(0.01)

        displayed = cfg.abstain_message if report.abstained else gen.answer
        res = _finalise(
            req.question,
            gen.answer,
            displayed,
            retrieval,
            gen,
            report,
            retrieval_ms,
            t_pipeline_start,
            req.persist,
            req.run_tag,
            meta,
        )
        yield format_sse("pipeline_finished", {"result": pipeline_result_to_dict(res)})


def _get_store_locked(collection: str | None = None):
    with _store_lock:
        return get_store(collection)


def _fast_passage_count(collection: str | None = None) -> int:
    """Return Chroma collection count quickly without cold-loading HuggingFace weights."""
    # Honour unit-test mocks on api.service.get_store
    if getattr(get_store, "__module__", "") != "src.retriever":
        return int(_get_store_locked(collection)._collection.count())

    import chromadb

    name = collection or settings.retrieval.collection_name
    with _store_lock:
        client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        try:
            return int(client.get_collection(name).count())
        except Exception:  # noqa: BLE001 - collection may not exist yet
            return 0


def get_health(probe_llm: bool = True) -> HealthResponse:
    """Perform health checks on LLM and vector store."""
    if probe_llm:
        from src.llm import health_check

        llm_ok, msg = health_check()
    else:
        llm_ok = True
        msg = f"{settings.llm.provider} configured ({settings.llm.generator_model})"

    chroma_ok = True
    count = 0
    try:
        count = _fast_passage_count()
    except Exception as exc:  # noqa: BLE001
        chroma_ok = False
        log.warning("ChromaDB health check failed: %s", exc)

    if llm_ok and chroma_ok and count > 0:
        status = "healthy"
    elif llm_ok or (chroma_ok and count > 0):
        status = "degraded"
    else:
        status = "unhealthy"

    return HealthResponse(
        status=status,
        provider=settings.llm.provider,
        generator_model=settings.llm.generator_model,
        llm_connected=llm_ok,
        llm_message=msg,
        chroma_connected=chroma_ok,
        passage_count=count,
    )


def get_corpus_status() -> CorpusStatusResponse:
    """Return Chroma passage count and staged files in data/raw/."""
    count = 0
    try:
        count = _fast_passage_count()
    except Exception:  # noqa: BLE001
        count = 0

    files: list[CorpusFileModel] = []
    if RAW_DIR.exists():
        for p in sorted(RAW_DIR.iterdir()):
            if p.is_file() and p.suffix.lower() in {".pdf", ".docx", ".md", ".txt"}:
                stat = p.stat()
                mod_iso = datetime.fromtimestamp(stat.st_mtime).isoformat()
                files.append(
                    CorpusFileModel(
                        filename=p.name,
                        size_bytes=stat.st_size,
                        modified_at=mod_iso,
                    )
                )

    return CorpusStatusResponse(
        collection_name=settings.retrieval.collection_name,
        passage_count=count,
        files=files,
        raw_directory=str(RAW_DIR),
    )


def reset_corpus() -> CorpusStatusResponse:
    """Rebuild the ChromaDB vector store index from scratch."""
    from src.ingest import build_index

    build_index(RAW_DIR, reset=True)
    return get_corpus_status()


def resolve_corpus_file(filename: str, raw_dir: Path | None = None) -> Path:
    """Resolve and validate a filename strictly inside RAW_DIR."""
    base_dir = (raw_dir or RAW_DIR).resolve()
    safe_name = Path(filename).name
    if not safe_name or safe_name != filename or safe_name in {".", ".."}:
        raise ValueError(f"Invalid filename: {filename!r}")

    target = (base_dir / safe_name).resolve()
    if target.parent != base_dir or not target.is_file():
        raise FileNotFoundError(f"Document not found: {safe_name}")
    return target


def get_corpus_file_preview(
    filename: str, raw_dir: Path | None = None
) -> CorpusFilePreviewResponse:
    """Return metadata and extracted RAG text for a document in data/raw/."""
    from src.ingest import _load_one

    target = resolve_corpus_file(filename, raw_dir=raw_dir)
    stat = target.stat()
    ext = target.suffix.lower()
    is_pdf = ext == ".pdf"

    page_count = 0
    extracted = ""
    try:
        docs = _load_one(target)
        page_count = len(docs)
        if is_pdf and docs:
            extracted = "\n\n".join(
                f"--- Page {d.metadata.get('page', idx + 1)} ---\n{d.page_content}"
                for idx, d in enumerate(docs)
            )
        else:
            extracted = "\n\n".join(d.page_content for d in docs)
    except Exception as exc:  # noqa: BLE001
        log.warning("Failed to extract preview for %s: %s", target.name, exc)

    return CorpusFilePreviewResponse(
        filename=target.name,
        extension=ext.lstrip("."),
        size_bytes=stat.st_size,
        modified_at=datetime.fromtimestamp(stat.st_mtime).isoformat(),
        is_pdf=is_pdf,
        page_count=page_count,
        total_chars=len(extracted),
        extracted_text=extracted,
    )


def delete_corpus_file(filename: str, raw_dir: Path | None = None) -> CorpusStatusResponse:
    """Remove a source document from disk and rebuild the ChromaDB vector index."""
    target = resolve_corpus_file(filename, raw_dir=raw_dir)
    target.unlink()
    return reset_corpus()


def get_system_config() -> SystemConfigResponse:
    """Get active runtime config and calibrated reference defaults."""
    cfg = settings.confidence
    active = ThresholdConfig(
        gate_a_threshold=cfg.gate_a_threshold,
        gate_b_threshold=cfg.gate_b_threshold,
        composite_threshold=cfg.composite_threshold,
        weights=list(cfg.weights),
        contradiction_cap=cfg.contradiction_cap,
        contradiction_margin=cfg.contradiction_margin,
        top_k=settings.retrieval.top_k,
        nli_premise=cfg.nli_premise,  # type: ignore[arg-type]
        nli_hypothesis=cfg.nli_hypothesis,  # type: ignore[arg-type]
    )
    return SystemConfigResponse(
        active=active,
        calibrated_defaults=CALIBRATED_DEFAULTS,
        provider=settings.llm.provider,
        generator_model=settings.llm.generator_model,
        judge_model=settings.llm.judge_model,
        scorer=settings.confidence.scorer,
        collection_name=settings.retrieval.collection_name,
    )


def update_system_config(req: UpdateConfigRequest) -> SystemConfigResponse:
    """Update runtime configuration settings."""
    if req.reset_to_defaults:
        settings.confidence.gate_a_threshold = CALIBRATED_DEFAULTS.gate_a_threshold
        settings.confidence.gate_b_threshold = CALIBRATED_DEFAULTS.gate_b_threshold
        settings.confidence.composite_threshold = CALIBRATED_DEFAULTS.composite_threshold
        settings.retrieval.top_k = CALIBRATED_DEFAULTS.top_k
        settings.confidence.nli_premise = CALIBRATED_DEFAULTS.nli_premise
        settings.confidence.nli_hypothesis = CALIBRATED_DEFAULTS.nli_hypothesis
    else:
        if req.gate_a_threshold is not None:
            settings.confidence.gate_a_threshold = req.gate_a_threshold
        if req.gate_b_threshold is not None:
            settings.confidence.gate_b_threshold = req.gate_b_threshold
        if req.composite_threshold is not None:
            settings.confidence.composite_threshold = req.composite_threshold
        if req.top_k is not None:
            settings.retrieval.top_k = req.top_k
        if req.nli_premise is not None:
            settings.confidence.nli_premise = req.nli_premise
        if req.nli_hypothesis is not None:
            settings.confidence.nli_hypothesis = req.nli_hypothesis
        if req.provider is not None:
            settings.llm.provider = req.provider  # type: ignore[assignment]
        if req.scorer is not None:
            settings.confidence.scorer = req.scorer  # type: ignore[assignment]

    return get_system_config()


def get_runs_telemetry(scope: str = "Interactive Studio Queries", limit: int = 500) -> RunsResponse:
    """Fetch query records and summary statistics from SQLite."""
    init_db()

    # Determine available scopes
    with connect() as conn:
        tags = [
            r["run_tag"]
            for r in conn.execute(
                "SELECT run_tag, MAX(id) AS last FROM queries WHERE run_tag IS NOT NULL "
                "GROUP BY run_tag ORDER BY last DESC"
            )
        ]
    scopes = ["Interactive Studio Queries", "HotpotQA Multi-Hop Sweep (Milestone 4)", *tags]

    # Load dataframe according to scope
    INTERACTIVE = "Interactive Studio Queries"
    HOTPOT = "HotpotQA Multi-Hop Sweep (Milestone 4)"

    if scope in (INTERACTIVE, HOTPOT):
        df = load_dataframe(limit=100_000)
        if "run_tag" in df.columns:
            df = df[df["run_tag"].isna()]
        if not df.empty and "sources" in df.columns:
            src = df["sources"].astype(str)
            is_hotpot = src.str.contains("hotpot:")
            is_empty = src.isin(["[]", ""])
            df = df[is_hotpot] if scope == HOTPOT else df[~is_hotpot & ~is_empty]
        df = df.tail(limit)
    else:
        df = load_dataframe(limit=limit, run_tag=scope)

    raw_runs = df.to_dict(orient="records") if not df.empty else []
    # Convert timestamps and NaNs
    for r in raw_runs:
        if isinstance(r.get("ts"), datetime):
            r["ts"] = r["ts"].isoformat()
        for k, v in list(r.items()):
            if v != v:  # NaN check
                r[k] = None

    stats_dict = summary_stats()
    stats = RunSummaryStats(**stats_dict)

    return RunsResponse(
        scope=scope,
        available_scopes=scopes,
        count=len(raw_runs),
        stats=stats,
        runs=raw_runs,
    )


def clear_runs_telemetry() -> None:
    """Wipe telemetry records from SQLite."""
    clear_db()


def explain_verdict(
    verdict: str,
    composite: float,
    gate_a_score: float,
    gate_b_score: float | None,
    claims: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Generate on-demand plain-English explanation for why a verdict was reached (Feature F1)."""
    claims = claims or []
    n_supported = sum(1 for c in claims if c.get("is_supported"))
    n_contradicted = sum(1 for c in claims if c.get("is_contradicted"))
    n_baseless = sum(1 for c in claims if c.get("taxonomy_label") == "baseless_information")

    points = []
    if verdict == "answer":
        summary = "Verified & Answered: High confidence from retrieved evidence to final answer."
        points.append(f"Pre-generation Gate A cleared with relevance score {gate_a_score:.3f} (above required {settings.confidence.gate_a_threshold:.2f}).")
        if gate_b_score is not None:
            points.append(f"Post-generation Gate B verified {n_supported} of {len(claims)} claim(s) with mean entailment {gate_b_score:.3f}.")
        points.append(f"Harmonic composite reached {composite:.3f}, indicating consistent agreement across both gates.")
    elif verdict == "flag_low_confidence":
        summary = "Answered with Warning: Borderline confidence across retrieval and claim verification."
        points.append(f"Gate A ({gate_a_score:.3f}) and Gate B ({gate_b_score or 0:.3f}) passed individually, but their weighted harmonic composite ({composite:.3f}) fell below the {settings.confidence.composite_threshold:.2f} safety threshold.")
        points.append("The answer is provided to the user, but flagged with an amber warning banner because either retrieval or entailment was marginal.")
    elif verdict == "abstain_no_context":
        summary = "Abstained (Gate A): Out-of-scope or insufficient context in the knowledge base."
        points.append(f"The ms-marco cross-encoder scored top retrieved passages at {gate_a_score:.3f}, failing the Gate A threshold ({settings.confidence.gate_a_threshold:.2f}).")
        points.append("Generation was short-circuited immediately, saving 100% of LLM compute and preventing ungrounded speculation.")
    else:
        summary = "Abstained (Gate B): Hallucination or factual conflict detected in the drafted answer."
        if n_contradicted > 0:
            points.append(f"Gate B caught {n_contradicted} factual contradiction(s) against the source documents. The contradiction veto rule automatically capped the groundedness score at {settings.confidence.contradiction_cap:.2f}.")
        elif n_baseless > 0:
            points.append(f"Gate B detected {n_baseless} baseless claim(s) that lack supporting premises in the retrieved context.")
        points.append("The drafted answer was withheld from the user to maintain 100% selective accuracy.")

    return {
        "verdict": verdict,
        "summary": summary,
        "points": points,
        "composite": round(composite, 3),
        "gate_a": round(gate_a_score, 3),
        "gate_b": round(gate_b_score, 3) if gate_b_score is not None else None,
    }


def get_benchmark_audit_data() -> dict[str, Any]:
    """Load Milestone 5 benchmark and calibration audit reports."""
    audit_file = REPORTS_DIR / "audit_m5.json"
    calib_file = REPORTS_DIR / "calibration.json"

    out: dict[str, Any] = {}
    if audit_file.exists():
        try:
            out["audit_m5"] = json.loads(audit_file.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            out["audit_m5_error"] = str(exc)

    if calib_file.exists():
        try:
            out["calibration"] = json.loads(calib_file.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            out["calibration_error"] = str(exc)

    return out
