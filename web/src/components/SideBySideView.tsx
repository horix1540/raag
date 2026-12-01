"use client";

import { Shield, AlertTriangle } from "lucide-react";
import type { PipelineResult } from "@/types/api";
import { VerdictBanner } from "./VerdictBanner";

interface SideBySideViewProps {
  guarded: PipelineResult;
  baseline: PipelineResult;
}

export function SideBySideView({ guarded, baseline }: SideBySideViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-white">
        <span>⚖️ Side-by-Side Arm Comparison: Guarded Pipeline vs. Baseline Control</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Col 1: Guarded Arm */}
        <div className="ink-card p-4 bg-[var(--color-surface-1)] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--color-border)]">
            <div className="flex items-center gap-2 font-semibold text-sm text-[var(--color-pass)]">
              <Shield className="w-4 h-4" />
              <span>Guarded Arm (2-Gate Active)</span>
            </div>
            <span className="font-mono text-xs text-[var(--color-text-muted)]">
              Composite: <strong className="text-white">{guarded.confidence.composite.toFixed(3)}</strong>
            </span>
          </div>

          <VerdictBanner
            verdict={guarded.confidence.verdict}
            explanation={guarded.confidence.explanation}
            composite={guarded.confidence.composite}
          />

          <div className="p-3.5 rounded-lg bg-[var(--color-surface-2)] text-xs text-[var(--color-text)] leading-relaxed space-y-2">
            <span className="font-semibold text-[var(--color-text-faint)] text-[10px] uppercase tracking-wider block">
              Guarded Output
            </span>
            <p className="whitespace-pre-wrap">{guarded.displayed_answer}</p>
          </div>
        </div>

        {/* Col 2: Baseline Arm */}
        <div className="ink-card p-4 bg-[var(--color-surface-1)] space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--color-border)]">
            <div className="flex items-center gap-2 font-semibold text-sm text-[var(--color-warn)]">
              <AlertTriangle className="w-4 h-4" />
              <span>Baseline Control Arm (Gates Unforced)</span>
            </div>
            <span className="font-mono text-xs text-[var(--color-text-muted)]">
              Composite: <strong className="text-white">{baseline.confidence.composite.toFixed(3)}</strong>
            </span>
          </div>

          <VerdictBanner
            verdict="answer"
            explanation="Baseline control arm: always answers regardless of Gate A or Gate B failure."
            arm="baseline"
            composite={baseline.confidence.composite}
          />

          <div className="p-3.5 rounded-lg bg-[var(--color-surface-2)] text-xs text-[var(--color-text)] leading-relaxed space-y-2">
            <span className="font-semibold text-[var(--color-text-faint)] text-[10px] uppercase tracking-wider block">
              Baseline Output
            </span>
            <p className="whitespace-pre-wrap">{baseline.displayed_answer}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
