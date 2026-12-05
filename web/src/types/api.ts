/* API types matching api/schemas.py exactly */

export type ExecutionArm = "guarded" | "prompt_only" | "baseline" | "side_by_side";
export type Provider = "ollama" | "groq" | "gemini";
export type VerifierScorer = "nli" | "llm" | "both";
export type NliPremise = "both" | "multi_hop" | "window" | "passage";
export type NliHypothesis = "claim" | "claim_clean" | "qa_short" | "qa";
export type VerdictType = "answer" | "flag_low_confidence" | "abstain_no_context" | "abstain_ungrounded";

export type StageStatus = "idle" | "running" | "completed" | "failed" | "skipped" | "flagged";
export type StageName = "retrieve" | "gate_a" | "generate" | "gate_b" | "decide";

export interface QueryRequest {
  question: string;
  arm: ExecutionArm;
  provider?: Provider;
  scorer?: VerifierScorer;
  nli_premise?: NliPremise;
  nli_hypothesis?: NliHypothesis;
  gate_a_threshold?: number;
  gate_b_threshold?: number;
  composite_threshold?: number;
  top_k?: number;
  collection?: string;
  persist?: boolean;
  run_tag?: string;
}

export interface Chunk {
  text: string;
  source: string;
  similarity: number;
  rerank_relevance: number | null;
  chunk_index: number | null;
  metadata: Record<string, unknown>;
}

export interface Retrieval {
  query: string;
  chunks: Chunk[];
  top_similarity: number;
  mean_similarity: number;
  similarity_margin: number;
}

export interface GateA {
  score: number;
  passed: boolean;
  rerank_relevancy: number;
  top_similarity: number;
  mean_similarity: number;
  similarity_margin: number;
  per_chunk_relevance: number[];
  llm_relevancy: number | null;
  llm_reason: string;
  latency_ms: number;
}

export interface ClaimScore {
  claim: string;
  best_context_index: number;
  best_premise_text: string;
  premise_type: string;
  entailment: number;
  neutral: number;
  contradiction: number;
  is_supported: boolean;
  is_contradicted: boolean;
  taxonomy_label: "supported" | "evident_conflict" | "baseless_information";
}

export interface GateB {
  score: number;
  passed: boolean;
  nli_faithfulness: number;
  claims: ClaimScore[];
  llm_faithfulness: number | null;
  llm_reason: string;
  latency_ms: number;
  taxonomy_counts: { supported: number; evident_conflict: number; baseless_information: number };
}

export interface ConfidenceReport {
  gate_a: GateA;
  gate_b: GateB | null;
  composite: number;
  verdict: VerdictType;
  explanation: string;
  abstained: boolean;
  generation_skipped: boolean;
}

export interface Generation {
  answer: string;
  prompt_tokens: number;
  completion_tokens: number;
  latency_ms: number;
  self_reported_insufficient: boolean;
}

export interface PipelineResult {
  question: string;
  answer: string;
  displayed_answer: string;
  verdict: VerdictType;
  sources: string[];
  retrieval: Retrieval;
  generation: Generation | null;
  confidence: ConfidenceReport;
  retrieval_ms: number;
  total_ms: number;
  row_id: number | null;
  meta: Record<string, unknown>;
}

export interface SideBySideResult {
  arm: "side_by_side";
  guarded: PipelineResult;
  baseline: PipelineResult;
}

export interface StageEvent {
  event: string;
  stage: StageName;
  status: StageStatus;
  message?: string;
  latency_ms?: number;
  data?: Record<string, unknown>;
}

export interface ThresholdConfig {
  gate_a_threshold: number;
  gate_b_threshold: number;
  composite_threshold: number;
  weights: number[];
  contradiction_cap: number;
  contradiction_margin: number;
  top_k: number;
  nli_premise: NliPremise;
  nli_hypothesis: NliHypothesis;
}

export interface SystemConfig {
  active: ThresholdConfig;
  calibrated_defaults: ThresholdConfig;
  provider: Provider;
  generator_model: string;
  judge_model: string;
  scorer: VerifierScorer;
  collection_name: string;
}

export interface CorpusFile {
  filename: string;
  size_bytes: number;
  modified_at: string;
}

export interface CorpusStatus {
  collection_name: string;
  passage_count: number;
  files: CorpusFile[];
  raw_directory: string;
}

export interface CorpusFilePreview {
  filename: string;
  extension: string;
  size_bytes: number;
  modified_at: string;
  is_pdf: boolean;
  page_count: number;
  total_chars: number;
  extracted_text: string;
}

export interface HealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  provider: Provider;
  generator_model: string;
  llm_connected: boolean;
  llm_message: string;
  chroma_connected: boolean;
  passage_count: number;
}

export interface RunStats {
  total: number;
  answered: number;
  abstained: number;
  flagged: number;
  abstention_rate: number;
  mean_composite: number;
  mean_latency_ms: number;
  total_conflicts: number;
  total_baseless: number;
}

export interface RunsData {
  scope: string;
  available_scopes: string[];
  count: number;
  stats: RunStats;
  runs: Record<string, unknown>[];
}

export interface SampleQuery {
  tag: string;
  question: string;
  rationale: string;
  color: string;
  expected: string;
}
