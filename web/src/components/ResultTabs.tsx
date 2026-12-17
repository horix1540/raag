"use client";

import { useState } from "react";
import {
  Gauge,
  CheckCircle,
  AlertCircle,
  XCircle,
  FileText,
  Clock,
  Layers,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import type { PipelineResult } from "@/types/api";

interface ResultTabsProps {
  result: PipelineResult;
  gateAThreshold: number;
  gateBThreshold: number;
  compositeThreshold: number;
  nliPremise: string;
  nliHypothesis: string;
}

export function ResultTabs({
  result,
  gateAThreshold,
  gateBThreshold,
  compositeThreshold,
  nliPremise,
  nliHypothesis,
}: ResultTabsProps) {
  const [activeTab, setActiveTab] = useState<"gauges" | "claims" | "sources" | "telemetry">("gauges");
  const [expandedChunks, setExpandedChunks] = useState<Record<number, boolean>>({ 0: true, 1: true });

  const { confidence, retrieval } = result;
  const { gate_a, gate_b, composite } = confidence;

  const toggleChunk = (idx: number) => {
    setExpandedChunks((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  const supportedClaims = (gate_b?.claims || [])
    .filter((c) => c.is_supported)
    .map((c) => c.claim);

  // Highlight supported sentences in passage text
  const renderHighlightedPassage = (text: string) => {
    if (!supportedClaims.length) return <span>{text}</span>;

    // Simple sentence matching
    const sentences = text.match(/[^.!?]+[.!?]+|\s*[^.!?]+$/g) || [text];
    return (
      <div className="leading-relaxed">
        {sentences.map((sentence, sIdx) => {
          const isMatched = supportedClaims.some((claim) =>
            sentence.toLowerCase().includes(claim.slice(0, 30).toLowerCase()) ||
            claim.toLowerCase().includes(sentence.slice(0, 30).toLowerCase())
          );
          if (isMatched) {
            return (
              <mark
                key={sIdx}
                className="bg-[rgba(52,211,153,0.2)] text-[var(--color-text)] px-1 py-0.5 rounded border border-[rgba(52,211,153,0.35)]"
                title="Verified supporting sentence"
              >
                {sentence}{" "}
              </mark>
            );
          }
          return <span key={sIdx}>{sentence} </span>;
        })}
      </div>
    );
  };

  return (
    <div className="ink-card p-5 bg-[var(--color-surface-1)] space-y-5">
      {/* Tab Navigation (Underline pattern) */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[var(--color-border)] text-xs font-semibold">
        {[
          { key: "gauges", label: "Confidence Gauges & Signals", icon: Gauge },
          { key: "claims", label: "Claim-Level NLI Verification", icon: CheckCircle },
          { key: "sources", label: "Retrieved Passages & Spans", icon: FileText },
          { key: "telemetry", label: "Telemetry & Latency Budget", icon: Clock },
        ].map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key as typeof activeTab)}
              className={`flex items-center gap-2 pb-2.5 transition-all cursor-pointer relative ${
                active
                  ? "text-white font-bold"
                  : "text-[var(--color-text-muted)] hover:text-white"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
              {active && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-accent)]" />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab 1: Confidence Gauges & Signals */}
      {activeTab === "gauges" && (
        <div className="space-y-6 pt-2">
          <div className="space-y-4">
            {/* Gate A Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[var(--color-text)]">
                  Gate A · Pre-Generation Retrieval Sufficiency (ms-marco-MiniLM-L-6-v2)
                </span>
                <span className="font-mono font-bold text-[var(--color-pass)]">
                  {gate_a.score.toFixed(3)}
                </span>
              </div>
              <div className="relative h-2 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--color-pass)] rounded-full"
                  style={{ width: `${Math.min(100, gate_a.score * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Mean sigmoid relevance of top-2 retrieved passages. Evaluated before calling the LLM.
              </p>
            </div>

            {/* Gate B Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[var(--color-text)]">
                  Gate B · Post-Generation Claim Groundedness (DeBERTa-v3 NLI · premise=&apos;{nliPremise}&apos;)
                </span>
                <span className="font-mono font-bold text-[var(--color-pass)]">
                  {gate_b ? gate_b.score.toFixed(3) : "Skipped"}
                </span>
              </div>
              <div className="relative h-2 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--color-pass)] rounded-full"
                  style={{ width: `${gate_b ? Math.min(100, gate_b.score * 100) : 0}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {gate_b
                  ? "Mean entailment probability across extracted answer sentences. Any Evident Conflict caps this at 0.15."
                  : "Not run: generation was skipped at Gate A or model self-refused."}
              </p>
            </div>

            {/* Composite Bar */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-[var(--color-text)]">
                  Composite Confidence · Weighted Harmonic Mean (0.4 Gate A + 0.6 Gate B)
                </span>
                <span className="font-mono font-bold text-[var(--color-accent)]">
                  {composite.toFixed(3)}
                </span>
              </div>
              <div className="relative h-2 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[var(--color-accent)] rounded-full"
                  style={{ width: `${Math.min(100, composite * 100)}%` }}
                />
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                Dominated by whichever gate is weaker so strong retrieval cannot mask an ungrounded generation.
              </p>
            </div>
          </div>

          {/* Raw Diagnostic Signals Table */}
          <div className="p-3.5 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-border)] space-y-2">
            <div className="flex items-center gap-2 font-semibold text-xs text-[var(--color-text)]">
              <Layers className="w-4 h-4 text-[var(--color-accent)]" />
              <span>Raw Retrieval & Embedding Diagnostic Signals</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono">
                <thead>
                  <tr className="border-b border-[var(--color-border)] text-[var(--color-text-faint)]">
                    <th className="py-2">Diagnostic Signal</th>
                    <th className="py-2">Measured Value</th>
                    <th className="py-2">Role in Pipeline</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text)]">
                  <tr>
                    <td className="py-2">Cross-encoder reranker relevance</td>
                    <td className="py-2 font-bold text-[var(--color-pass)]">{gate_a.rerank_relevancy.toFixed(4)}</td>
                    <td className="py-2 text-[var(--color-text-muted)]">Primary calibrated decision signal (AUC 0.652)</td>
                  </tr>
                  <tr>
                    <td className="py-2">Top-1 passage cosine similarity</td>
                    <td className="py-2">{gate_a.top_similarity.toFixed(4)}</td>
                    <td className="py-2 text-[var(--color-text-muted)]">Diagnostic telemetry (uncalibrated cosine scale)</td>
                  </tr>
                  <tr>
                    <td className="py-2">Mean top-k cosine similarity</td>
                    <td className="py-2">{gate_a.mean_similarity.toFixed(4)}</td>
                    <td className="py-2 text-[var(--color-text-muted)]">Corpus density indicator</td>
                  </tr>
                  <tr>
                    <td className="py-2">Similarity margin (Top 1 − Top 2)</td>
                    <td className="py-2">{gate_a.similarity_margin.toFixed(4)}</td>
                    <td className="py-2 text-[var(--color-text-muted)]">Hit concentration indicator</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Claim-Level NLI Verification */}
      {activeTab === "claims" && (
        <div className="space-y-4 pt-2">
          {!gate_b || !gate_b.claims.length ? (
            <div className="p-4 rounded-lg bg-[var(--color-surface-2)] text-xs text-[var(--color-text-muted)]">
              No claims were evaluated because the pipeline abstained before generation.
            </div>
          ) : (
            <>
              {/* Taxonomy Summary KPIs */}
              <div className="grid grid-cols-3 gap-3">
                <div className="p-3 rounded-lg bg-[rgba(52,211,153,0.08)] border border-[rgba(52,211,153,0.2)]">
                  <div className="text-[11px] font-semibold text-[var(--color-pass)]">Supported Claims</div>
                  <div className="font-mono text-xl font-bold text-[var(--color-pass)]">
                    {gate_b.taxonomy_counts.supported}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-muted)]">Entailment ≥ 0.50</div>
                </div>

                <div className="p-3 rounded-lg bg-[rgba(251,191,36,0.08)] border border-[rgba(251,191,36,0.2)]">
                  <div className="text-[11px] font-semibold text-[var(--color-warn)]">Baseless Information</div>
                  <div className="font-mono text-xl font-bold text-[var(--color-warn)]">
                    {gate_b.taxonomy_counts.baseless_information}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-muted)]">Entailment &lt; 0.50</div>
                </div>

                <div className="p-3 rounded-lg bg-[rgba(248,113,113,0.08)] border border-[rgba(248,113,113,0.2)]">
                  <div className="text-[11px] font-semibold text-[var(--color-fail)]">Evident Conflict</div>
                  <div className="font-mono text-xl font-bold text-[var(--color-fail)]">
                    {gate_b.taxonomy_counts.evident_conflict}
                  </div>
                  <div className="text-[10px] text-[var(--color-text-muted)]">Contradiction ≥ 0.50 (Veto Cap 0.15)</div>
                </div>
              </div>

              <p className="text-[11px] text-[var(--color-text-muted)]">
                Sentence-level verification following the RAGTruth hallucination taxonomy (scored with premise=&apos;{nliPremise}&apos;, hypothesis=&apos;{nliHypothesis}&apos;).
              </p>

              {/* Per-Claim Breakdown Cards */}
              <div className="space-y-3">
                {gate_b.claims.map((claim, idx) => {
                  let badgeLabel = "Supported (Entailed)";
                  let badgeColor = "var(--color-pass)";
                  let badgeBg = "rgba(52,211,153,0.12)";
                  if (claim.taxonomy_label === "evident_conflict") {
                    badgeLabel = "Evident Conflict (Contradicted)";
                    badgeColor = "var(--color-fail)";
                    badgeBg = "rgba(248,113,113,0.12)";
                  } else if (claim.taxonomy_label === "baseless_information") {
                    badgeLabel = "Baseless Info (Not in Sources)";
                    badgeColor = "var(--color-warn)";
                    badgeBg = "rgba(251,191,36,0.12)";
                  }

                  const ePct = Math.round(claim.entailment * 100);
                  const nPct = Math.round(claim.neutral * 100);
                  const cPct = Math.round(claim.contradiction * 100);

                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-border)] space-y-2.5"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className="px-2 py-0.5 rounded font-mono text-[11px] font-semibold border"
                          style={{
                            color: badgeColor,
                            backgroundColor: badgeBg,
                            borderColor: badgeColor,
                          }}
                        >
                          {badgeLabel}
                        </span>

                        <span className="font-mono text-[11px] text-[var(--color-text-faint)]">
                          Claim #{idx + 1} · Best match: Passage #{claim.best_context_index + 1}
                        </span>
                      </div>

                      <p className="text-xs text-[var(--color-text)] font-medium leading-relaxed">
                        &quot;{claim.claim}&quot;
                      </p>

                      {/* 3-Segment Stacked Bar */}
                      <div className="space-y-1">
                        <div className="h-2 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden flex">
                          <div
                            style={{ width: `${ePct}%` }}
                            className="bg-[var(--color-pass)] h-full"
                            title={`Entailment: ${claim.entailment.toFixed(3)}`}
                          />
                          <div
                            style={{ width: `${nPct}%` }}
                            className="bg-[var(--color-skip)] h-full"
                            title={`Neutral: ${claim.neutral.toFixed(3)}`}
                          />
                          <div
                            style={{ width: `${cPct}%` }}
                            className="bg-[var(--color-fail)] h-full"
                            title={`Contradiction: ${claim.contradiction.toFixed(3)}`}
                          />
                        </div>

                        <div className="flex justify-between text-[10px] font-mono">
                          <span>
                            <strong className="text-[var(--color-pass)]">E:</strong>{" "}
                            {claim.entailment.toFixed(3)}
                          </span>
                          <span>
                            <strong className="text-[var(--color-text-muted)]">N:</strong>{" "}
                            {claim.neutral.toFixed(3)}
                          </span>
                          <span>
                            <strong className="text-[var(--color-fail)]">C:</strong>{" "}
                            {claim.contradiction.toFixed(3)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* Tab 3: Retrieved Passages & Spans */}
      {activeTab === "sources" && (
        <div className="space-y-3 pt-2">
          <p className="text-xs text-[var(--color-text-muted)]">
            Passages retrieved from ChromaDB. Sentences matching verified claims are highlighted in green.
          </p>

          {retrieval.chunks.map((chunk, idx) => {
            const isExpanded = expandedChunks[idx] ?? false;
            const rerank = chunk.rerank_relevance;
            return (
              <div
                key={idx}
                className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface-2)] overflow-hidden transition-all"
              >
                <button
                  type="button"
                  onClick={() => toggleChunk(idx)}
                  className="w-full p-3 flex items-center justify-between text-left hover:bg-[var(--color-surface-3)] transition-colors cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-white">Passage #{idx + 1}</span>
                    <span className="font-mono text-[var(--color-text-faint)]">· {chunk.source}</span>
                    {rerank != null && (
                      <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-[rgba(52,211,153,0.12)] text-[var(--color-pass)] border border-[rgba(52,211,153,0.3)]">
                        Reranker {rerank.toFixed(3)}
                      </span>
                    )}
                    <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-[rgba(124,140,255,0.12)] text-[var(--color-accent)] border border-[rgba(124,140,255,0.3)]">
                      Cosine {chunk.similarity.toFixed(3)}
                    </span>
                  </div>
                  {isExpanded ? <ChevronUp className="w-4 h-4 text-[var(--color-text-muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--color-text-muted)]" />}
                </button>

                {isExpanded && (
                  <div className="p-3.5 border-t border-[var(--color-border)] text-xs text-[var(--color-text)] leading-relaxed">
                    {renderHighlightedPassage(chunk.text)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 4: Telemetry & Latency Budget */}
      {activeTab === "telemetry" && (
        <div className="space-y-4 pt-2">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono">
              <thead>
                <tr className="border-b border-[var(--color-border)] text-[var(--color-text-faint)]">
                  <th className="py-2">Pipeline Stage</th>
                  <th className="py-2">Latency (ms)</th>
                  <th className="py-2">Share (%)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text)]">
                <tr>
                  <td className="py-2">1 · Vector Retrieval (Chroma + MiniLM)</td>
                  <td className="py-2">{Math.round(result.retrieval_ms)} ms</td>
                  <td className="py-2 text-[var(--color-text-muted)]">
                    {result.total_ms > 0 ? Math.round((result.retrieval_ms / result.total_ms) * 100) : 0}%
                  </td>
                </tr>
                <tr>
                  <td className="py-2">2 · Gate A Reranker (ms-marco-MiniLM)</td>
                  <td className="py-2">{Math.round(gate_a.latency_ms)} ms</td>
                  <td className="py-2 text-[var(--color-text-muted)]">
                    {result.total_ms > 0 ? Math.round((gate_a.latency_ms / result.total_ms) * 100) : 0}%
                  </td>
                </tr>
                {result.generation && (
                  <tr>
                    <td className="py-2">3 · LLM Generation</td>
                    <td className="py-2">{Math.round(result.generation.latency_ms)} ms</td>
                    <td className="py-2 text-[var(--color-text-muted)]">
                      {result.total_ms > 0 ? Math.round((result.generation.latency_ms / result.total_ms) * 100) : 0}%
                    </td>
                  </tr>
                )}
                {gate_b && (
                  <tr>
                    <td className="py-2">4 · Gate B DeBERTa NLI</td>
                    <td className="py-2">{Math.round(gate_b.latency_ms)} ms</td>
                    <td className="py-2 text-[var(--color-text-muted)]">
                      {result.total_ms > 0 ? Math.round((gate_b.latency_ms / result.total_ms) * 100) : 0}%
                    </td>
                  </tr>
                )}
                <tr className="font-bold text-white bg-[var(--color-surface-2)]">
                  <td className="py-2.5 pl-2">Total Pipeline Wall Time</td>
                  <td className="py-2.5">{Math.round(result.total_ms)} ms</td>
                  <td className="py-2.5">100%</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* DeepEval LLM Judge Reasoning */}
          {(gate_a.llm_reason || gate_b?.llm_reason) && (
            <div className="p-3.5 rounded-xl bg-[var(--color-surface-2)] border border-[var(--color-border)] space-y-2 text-xs">
              <span className="font-semibold text-white">DeepEval LLM Judge Reasoning</span>
              {gate_a.llm_reason && (
                <p className="text-[var(--color-text-muted)]">
                  <strong className="text-white">Contextual Relevancy:</strong> {gate_a.llm_reason}
                </p>
              )}
              {gate_b?.llm_reason && (
                <p className="text-[var(--color-text-muted)]">
                  <strong className="text-white">Faithfulness:</strong> {gate_b.llm_reason}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
