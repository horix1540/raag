"use client";

import { Shield, Gauge, Layers, Clock } from "lucide-react";
import type { ConfidenceReport } from "@/types/api";

interface VerificationInspectorProps {
  confidence: ConfidenceReport;
  timings: {
    retrieval_ms: number;
    gate_a_ms: number;
    generate_ms?: number;
    gate_b_ms?: number;
    total_ms: number;
  };
  gateAThreshold: number;
  gateBThreshold: number;
  compositeThreshold: number;
}

export function VerificationInspector({
  confidence,
  timings,
  gateAThreshold,
  gateBThreshold,
  compositeThreshold,
}: VerificationInspectorProps) {
  const { gate_a, gate_b, composite } = confidence;

  const renderGauge = (
    label: string,
    value: number | null,
    threshold: number,
    passed: boolean | null
  ) => {
    const valPct = value != null ? Math.min(100, Math.max(0, value * 100)) : 0;
    const threshPct = Math.min(100, Math.max(0, threshold * 100));
    const color =
      passed === true
        ? "var(--color-pass)"
        : passed === false
        ? "var(--color-fail)"
        : "var(--color-skip)";

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-[var(--color-text)] font-medium">{label}</span>
          <span className="font-mono text-xs font-semibold" style={{ color }}>
            {value != null ? value.toFixed(3) : "Skipped"}
          </span>
        </div>

        <div className="relative h-2 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden">
          {/* Fill bar */}
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${valPct}%`, backgroundColor: color }}
          />

          {/* Threshold marker needle */}
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_4px_#fff] z-10"
            style={{ left: `${threshPct}%` }}
            title={`Threshold: ${threshold.toFixed(2)}`}
          />
        </div>

        <div className="flex justify-between text-[10px] font-mono text-[var(--color-text-faint)]">
          <span>0.00</span>
          <span className="text-white font-medium">Req ≥ {threshold.toFixed(2)}</span>
          <span>1.00</span>
        </div>
      </div>
    );
  };

  const waterfallRows = [
    { label: "1. Vector Retrieval", ms: timings.retrieval_ms, color: "var(--color-info)" },
    { label: "2. Gate A Reranker", ms: timings.gate_a_ms, color: "var(--color-accent)" },
    { label: "3. LLM Generation", ms: timings.generate_ms || 0, color: "var(--color-warn)" },
    { label: "4. Gate B DeBERTa NLI", ms: timings.gate_b_ms || 0, color: "var(--color-pass)" },
  ];

  return (
    <div className="ink-card p-5 bg-[var(--color-surface-1)] sticky top-20 space-y-5">
      {/* Title */}
      <div className="flex items-center justify-between pb-3.5 border-b border-[var(--color-border)] text-xs">
        <div className="flex items-center gap-2 font-semibold text-[var(--color-text-faint)] uppercase tracking-wider">
          <Gauge className="w-4 h-4 text-[var(--color-accent)]" />
          <span>Verification Inspector</span>
        </div>
        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--color-surface-2)] text-[var(--color-text-muted)] border border-[var(--color-border)]">
          38% Telemetry Rail
        </span>
      </div>

      {/* Gauges Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-muted)]">
          <Shield className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          <span>Inline Confidence Gauges</span>
        </div>

        {renderGauge("Gate A · Sufficiency", gate_a.score, gateAThreshold, gate_a.passed)}
        {renderGauge("Gate B · Groundedness", gate_b?.score ?? null, gateBThreshold, gate_b?.passed ?? null)}
        {renderGauge("Harmonic Composite", composite, compositeThreshold, composite >= compositeThreshold)}
      </div>

      {/* Latency Waterfall Section */}
      <div className="pt-3 border-t border-[var(--color-border)] space-y-3">
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-[var(--color-text-muted)]">
            <Clock className="w-3.5 h-3.5 text-[var(--color-accent)]" />
            <span>Wall Latency Waterfall</span>
          </div>
          <span className="font-mono text-xs font-bold text-[var(--color-text)]">
            {Math.round(timings.total_ms)} ms
          </span>
        </div>

        <div className="space-y-2">
          {waterfallRows.map((row) => {
            const pct = timings.total_ms > 0 ? (row.ms / timings.total_ms) * 100 : 0;
            return (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px] font-mono">
                  <span className="text-[var(--color-text-muted)]">{row.label}</span>
                  <span className="text-[var(--color-text)] font-medium">
                    {Math.round(row.ms)} ms ({Math.round(pct)}%)
                  </span>
                </div>
                <div className="h-1.5 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(2, pct)}%`, backgroundColor: row.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
