"""Pydantic schemas for Confidence-Aware RAG API.

Provides full type validation and documentation for all pipeline requests,
responses, telemetry metrics, and SSE streaming events.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

# --- Query Requests & Responses ----------------------------------------------

ExecutionArm = Literal["guarded", "prompt_only", "baseline", "side_by_side"]
Provider = Literal["ollama", "groq", "gemini"]
VerifierScorer = Literal["nli", "llm", "both"]
NliPremise = Literal["both", "multi_hop", "window", "passage"]
NliHypothesis = Literal["claim", "claim_clean", "qa_short", "qa"]
VerdictType = Literal["answer", "flag_low_confidence", "abstain_no_context", "abstain_ungrounded"]


class QueryRequest(BaseModel):
    question: str = Field(..., description="The query to evaluate against the knowledge base")
    arm: ExecutionArm = Field(default="guarded", description="Pipeline execution arm")
    provider: Provider | None = Field(default=None, description="Override LLM provider")
    scorer: VerifierScorer | None = Field(default=None, description="Override confidence scorer backend")
    nli_premise: NliPremise | None = Field(default=None, description="Override Gate B NLI premise mode")
    nli_hypothesis: NliHypothesis | None = Field(default=None, description="Override NLI hypothesis construction")
    gate_a_threshold: float | None = Field(default=None, ge=0.0, le=1.0, description="Override Gate A threshold")
    gate_b_threshold: float | None = Field(default=None, ge=0.0, le=1.0, description="Override Gate B threshold")
    composite_threshold: float | None = Field(default=None, ge=0.0, le=1.0, description="Override composite threshold")
    top_k: int | None = Field(default=None, ge=1, le=12, description="Override top-k retrieved chunks")
    collection: str | None = Field(default=None, description="ChromaDB collection name")
    persist: bool = Field(default=True, description="Whether to persist telemetry to SQLite")
    run_tag: str | None = Field(default=None, description="Benchmark or session run tag")


class ChunkModel(BaseModel):
    text: str
    source: str
    similarity: float
    rerank_relevance: float | None = None
    chunk_index: int | None = None
    metadata: dict[str, Any] = Field(default_factory=dict)


class RetrievalModel(BaseModel):
    query: str
    chunks: list[ChunkModel]
    top_similarity: float
    mean_similarity: float
    similarity_margin: float


class GateAModel(BaseModel):
    score: float
    passed: bool
    rerank_relevancy: float
    top_similarity: float
    mean_similarity: float
    similarity_margin: float
    per_chunk_relevance: list[float] = Field(default_factory=list)
    llm_relevancy: float | None = None
    llm_reason: str = ""
    latency_ms: float = 0.0


class ClaimScoreModel(BaseModel):
    claim: str
    best_context_index: int
    best_premise_text: str = ""
    premise_type: str = "passage"
    entailment: float
    neutral: float
    contradiction: float
    is_supported: bool
    is_contradicted: bool
    taxonomy_label: str  # "supported" | "evident_conflict" | "baseless_information"


class GateBModel(BaseModel):
    score: float
    passed: bool
    nli_faithfulness: float
    claims: list[ClaimScoreModel] = Field(default_factory=list)
    llm_faithfulness: float | None = None
    llm_reason: str = ""
    latency_ms: float = 0.0
    taxonomy_counts: dict[str, int] = Field(
        default_factory=lambda: {"supported": 0, "evident_conflict": 0, "baseless_information": 0}
    )


class ConfidenceReportModel(BaseModel):
    gate_a: GateAModel
    gate_b: GateBModel | None
    composite: float
    verdict: VerdictType
    explanation: str
    abstained: bool
    generation_skipped: bool


class GenerationModel(BaseModel):
    answer: str
    prompt_tokens: int = 0
    completion_tokens: int = 0
    latency_ms: float = 0.0
    self_reported_insufficient: bool = False


class PipelineResultModel(BaseModel):
    question: str
    answer: str
    displayed_answer: str
    verdict: VerdictType
    sources: list[str]
    retrieval: RetrievalModel
    generation: GenerationModel | None
    confidence: ConfidenceReportModel
    retrieval_ms: float
    total_ms: float
    row_id: int | None = None
    meta: dict[str, Any] = Field(default_factory=dict)


class SideBySideResponse(BaseModel):
    arm: Literal["side_by_side"] = "side_by_side"
    guarded: PipelineResultModel
    baseline: PipelineResultModel


# --- Real-Time SSE Event Schemas ---------------------------------------------

class StageEvent(BaseModel):
    event: str  # e.g. "stage_update", "stage_completed", "pipeline_finished", "error"
    stage: str  # "retrieve", "gate_a", "generate", "gate_b", "decide"
    status: Literal["idle", "running", "completed", "failed", "skipped", "flagged"]
    message: str = ""
    latency_ms: float | None = None
    data: dict[str, Any] | None = None


# --- Configuration & Calibration ---------------------------------------------

class ThresholdConfig(BaseModel):
    gate_a_threshold: float
    gate_b_threshold: float
    composite_threshold: float
    weights: list[float]
    contradiction_cap: float
    contradiction_margin: float
    top_k: int
    nli_premise: NliPremise
    nli_hypothesis: NliHypothesis


class SystemConfigResponse(BaseModel):
    active: ThresholdConfig
    calibrated_defaults: ThresholdConfig
    provider: Provider
    generator_model: str
    judge_model: str
    scorer: VerifierScorer
    collection_name: str


class UpdateConfigRequest(BaseModel):
    gate_a_threshold: float | None = None
    gate_b_threshold: float | None = None
    composite_threshold: float | None = None
    top_k: int | None = None
    nli_premise: NliPremise | None = None
    nli_hypothesis: NliHypothesis | None = None
    provider: Provider | None = None
    scorer: VerifierScorer | None = None
    reset_to_defaults: bool = False


# --- Corpus & Indexing -------------------------------------------------------

class CorpusFileModel(BaseModel):
    filename: str
    size_bytes: int
    modified_at: str


class CorpusStatusResponse(BaseModel):
    collection_name: str
    passage_count: int
    files: list[CorpusFileModel]
    raw_directory: str


class CorpusFilePreviewResponse(BaseModel):
    filename: str
    extension: str
    size_bytes: int
    modified_at: str
    is_pdf: bool
    page_count: int
    total_chars: int
    extracted_text: str


# --- Health & Diagnostics ----------------------------------------------------

class HealthResponse(BaseModel):
    status: Literal["healthy", "degraded", "unhealthy"]
    provider: Provider
    generator_model: str
    llm_connected: bool
    llm_message: str
    chroma_connected: bool
    passage_count: int


# --- Telemetry & Audit Runs --------------------------------------------------

class RunSummaryStats(BaseModel):
    total: int
    answered: int
    abstained: int
    flagged: int
    abstention_rate: float
    mean_composite: float
    mean_latency_ms: float
    total_conflicts: int
    total_baseless: int


class RunsResponse(BaseModel):
    scope: str
    available_scopes: list[str]
    count: int
    stats: RunSummaryStats
    runs: list[dict[str, Any]]
