"use client";

import { motion } from "framer-motion";
import { Check, X, Minus, Loader2, ShieldCheck, Database, FileText, Cpu } from "lucide-react";
import type { StageStatus } from "@/types/api";

export interface StageInfo {
  id: string;
  label: string;
  sublabel: string;
  status: StageStatus;
  latency_ms?: number;
  metric?: string;
  icon: typeof Database;
}

interface VerificationRailProps {
  stages: StageInfo[];
  isStreaming?: boolean;
}

export function VerificationRail({ stages }: VerificationRailProps) {
  const getBadge = (status: StageStatus) => {
    switch (status) {
      case "running":
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[rgba(124,140,255,0.15)] text-[var(--color-accent)] border border-[rgba(124,140,255,0.3)] animate-pulse">
            <Loader2 className="w-2.5 h-2.5 animate-spin" />
            RUNNING
          </span>
        );
      case "completed":
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[rgba(52,211,153,0.12)] text-[var(--color-pass)] border border-[rgba(52,211,153,0.25)]">
            <Check className="w-2.5 h-2.5" />
            PASSED
          </span>
        );
      case "failed":
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[rgba(248,113,113,0.12)] text-[var(--color-fail)] border border-[rgba(248,113,113,0.25)]">
            <X className="w-2.5 h-2.5" />
            FAILED
          </span>
        );
      case "skipped":
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[rgba(100,116,139,0.12)] text-[var(--color-skip)] border border-[rgba(100,116,139,0.2)]">
            <Minus className="w-2.5 h-2.5" />
            SKIPPED
          </span>
        );
      case "flagged":
        return (
          <span className="flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-[rgba(251,191,36,0.12)] text-[var(--color-warn)] border border-[rgba(251,191,36,0.25)]">
            FLAGGED
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-mono text-[var(--color-text-faint)] px-2 py-0.5">
            IDLE
          </span>
        );
    }
  };

  const getNodeColor = (status: StageStatus) => {
    switch (status) {
      case "running":
        return "border-[var(--color-accent)] shadow-[0_0_12px_rgba(124,140,255,0.4)] bg-[var(--color-surface-3)]";
      case "completed":
        return "border-[var(--color-pass)] bg-[rgba(52,211,153,0.1)] text-[var(--color-pass)]";
      case "failed":
        return "border-[var(--color-fail)] bg-[rgba(248,113,113,0.1)] text-[var(--color-fail)]";
      case "skipped":
        return "border-[var(--color-skip)] opacity-60 bg-[var(--color-surface-2)] text-[var(--color-skip)]";
      case "flagged":
        return "border-[var(--color-warn)] bg-[rgba(251,191,36,0.1)] text-[var(--color-warn)]";
      default:
        return "border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text-faint)]";
    }
  };

  return (
    <div className="w-full ink-card p-5 bg-[var(--color-surface-1)]">
      <div className="flex items-center justify-between mb-4 text-xs">
        <span className="font-semibold uppercase tracking-wider text-[var(--color-text-faint)] flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          5-Stage Live Verification Rail
        </span>
        <span className="text-[11px] font-mono text-[var(--color-text-muted)]">
          Real-Time Latency & Gate Trajectory
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {stages.map((stage, idx) => {
          const Icon = stage.icon;
          return (
            <motion.div
              key={stage.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className={`p-3.5 rounded-xl border flex flex-col justify-between transition-all ${getNodeColor(
                stage.status
              )}`}
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1.5">
                  <div className="flex items-center gap-1.5">
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[11px] font-bold tracking-tight text-[var(--color-text)]">
                      {stage.label}
                    </span>
                  </div>
                  {getBadge(stage.status)}
                </div>

                <p className="text-[11px] text-[var(--color-text-muted)] mb-2">
                  {stage.sublabel}
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[var(--color-border)] font-mono text-[11px]">
                <span className="text-[var(--color-text-faint)]">
                  {stage.metric || "--"}
                </span>
                <span className="text-[var(--color-text-muted)] font-medium">
                  {stage.latency_ms != null ? `${Math.round(stage.latency_ms)} ms` : "--"}
                </span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export const DEFAULT_STAGES: StageInfo[] = [
  {
    id: "retrieve",
    label: "1 · Retrieve",
    sublabel: "Vector bi-encoder",
    status: "idle",
    icon: Database,
  },
  {
    id: "gate_a",
    label: "2 · Gate A",
    sublabel: "Relevance reranker",
    status: "idle",
    icon: ShieldCheck,
  },
  {
    id: "generate",
    label: "3 · Generate",
    sublabel: "Constrained LLM draft",
    status: "idle",
    icon: Cpu,
  },
  {
    id: "gate_b",
    label: "4 · Gate B",
    sublabel: "DeBERTa NLI groundedness",
    status: "idle",
    icon: FileText,
  },
  {
    id: "decide",
    label: "5 · Decide",
    sublabel: "Harmonic composite & veto",
    status: "idle",
    icon: ShieldCheck,
  },
];
