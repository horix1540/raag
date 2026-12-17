"use client";

import { Activity, ShieldCheck, FileCheck, Clock } from "lucide-react";
import type { ConfidenceReport } from "@/types/api";

interface KPICardsProps {
  confidence: ConfidenceReport;
  totalMs: number;
  gateAThreshold: number;
  gateBThreshold: number;
  compositeThreshold: number;
}

export function KPICards({
  confidence,
  totalMs,
  gateAThreshold,
  gateBThreshold,
  compositeThreshold,
}: KPICardsProps) {
  const { gate_a, gate_b, composite, abstained } = confidence;

  // Gate A color
  const gaColor = gate_a.passed ? "var(--color-pass)" : "var(--color-fail)";

  // Gate B color
  let gbVal = "--";
  let gbColor = "var(--color-skip)";
  if (gate_b) {
    gbVal = gate_b.score.toFixed(3);
    gbColor = gate_b.passed ? "var(--color-pass)" : "var(--color-fail)";
  } else {
    gbVal = "Skipped";
  }

  // Composite color
  let compColor = "var(--color-fail)";
  if (!abstained) {
    compColor = composite >= compositeThreshold ? "var(--color-pass)" : "var(--color-warn)";
  }

  const gatesLatencyMs =
    (gate_a.latency_ms || 0) + (gate_b?.latency_ms || 0);

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
      {/* 1. Gate A Relevance */}
      <div className="ink-card p-4 bg-[var(--color-surface-1)]">
        <div className="flex items-center justify-between text-xs text-[var(--color-text-faint)] mb-1.5">
          <span className="font-semibold uppercase tracking-wider">Gate A · Relevance</span>
          <Activity className="w-3.5 h-3.5" style={{ color: gaColor }} />
        </div>
        <div className="font-mono text-2xl font-bold tracking-tight mb-1" style={{ color: gaColor }}>
          {gate_a.score.toFixed(3)}
        </div>
        <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
          Threshold ≥ {gateAThreshold.toFixed(2)}
        </div>
      </div>

      {/* 2. Gate B Support */}
      <div className="ink-card p-4 bg-[var(--color-surface-1)]">
        <div className="flex items-center justify-between text-xs text-[var(--color-text-faint)] mb-1.5">
          <span className="font-semibold uppercase tracking-wider">Gate B · Support</span>
          <FileCheck className="w-3.5 h-3.5" style={{ color: gbColor }} />
        </div>
        <div className="font-mono text-2xl font-bold tracking-tight mb-1" style={{ color: gbColor }}>
          {gbVal}
        </div>
        <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
          Threshold ≥ {gateBThreshold.toFixed(2)}
        </div>
      </div>

      {/* 3. Composite */}
      <div className="ink-card p-4 bg-[var(--color-surface-1)]">
        <div className="flex items-center justify-between text-xs text-[var(--color-text-faint)] mb-1.5">
          <span className="font-semibold uppercase tracking-wider">Composite</span>
          <ShieldCheck className="w-3.5 h-3.5" style={{ color: compColor }} />
        </div>
        <div className="font-mono text-2xl font-bold tracking-tight mb-1" style={{ color: compColor }}>
          {composite.toFixed(3)}
        </div>
        <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
          Weights 0.4 A / 0.6 B
        </div>
      </div>

      {/* 4. Total Latency */}
      <div className="ink-card p-4 bg-[var(--color-surface-1)]">
        <div className="flex items-center justify-between text-xs text-[var(--color-text-faint)] mb-1.5">
          <span className="font-semibold uppercase tracking-wider">Total Latency</span>
          <Clock className="w-3.5 h-3.5 text-[var(--color-accent)]" />
        </div>
        <div className="font-mono text-2xl font-bold tracking-tight text-[var(--color-text)] mb-1">
          {(totalMs / 1000).toFixed(2)} s
        </div>
        <div className="text-[11px] font-mono text-[var(--color-text-muted)]">
          Gates: {Math.round(gatesLatencyMs)} ms
        </div>
      </div>
    </div>
  );
}
