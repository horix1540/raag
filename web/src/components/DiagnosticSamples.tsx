"use client";

import { ArrowRight, List, AlertTriangle, HelpCircle, Ban } from "lucide-react";
import type { SampleQuery } from "@/types/api";

export const SAMPLE_QUERIES: SampleQuery[] = [
  {
    tag: "Lists · Grounded Pass",
    question: "What are the five stages of a standard RAG pipeline?",
    rationale: "In the notes: passes Gate A (0.50) & Gate B (0.997) -> Answered.",
    color: "#34D399",
    expected: "Pass",
  },
  {
    tag: "False Alarm · NLI Edge Case",
    question: "What is the difference between Baseless Information and Evident Conflict?",
    rationale: "In the notes: compare Gate B v1 (passage) vs v2 (3-sentence windows).",
    color: "#FBBF24",
    expected: "Edge Case",
  },
  {
    tag: "Reasoning · Multi-Claim",
    question: "Why can faithfulness only be computed after generation?",
    rationale: "In the notes: tests multi-sentence explanation & claim verification.",
    color: "#7C8CFF",
    expected: "Multi-Claim",
  },
  {
    tag: "Out of Scope · Gate A Refusal",
    question: "What is the average annual rainfall in the Amazon basin?",
    rationale: "Not in the notes: Gate A refuses in ~15 ms before the LLM ever runs.",
    color: "#F87171",
    expected: "Refusal",
  },
];

interface DiagnosticSamplesProps {
  onSelect: (question: string) => void;
  disabled?: boolean;
}

export function DiagnosticSamples({ onSelect, disabled }: DiagnosticSamplesProps) {
  const getIcon = (expected: string) => {
    switch (expected) {
      case "Pass":
        return <List className="w-3.5 h-3.5 text-[var(--color-pass)]" />;
      case "Edge Case":
        return <AlertTriangle className="w-3.5 h-3.5 text-[var(--color-warn)]" />;
      case "Multi-Claim":
        return <HelpCircle className="w-3.5 h-3.5 text-[var(--color-accent)]" />;
      case "Refusal":
        return <Ban className="w-3.5 h-3.5 text-[var(--color-fail)]" />;
      default:
        return null;
    }
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold uppercase tracking-wider text-[var(--color-text-faint)]">
          Diagnostic Sample Queries
        </span>
        <span className="text-[var(--color-text-muted)] text-[11px]">
          Pre-calibrated scenarios testing pipeline gates
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {SAMPLE_QUERIES.map((sample) => (
          <button
            key={sample.tag}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(sample.question)}
            className="ink-card text-left p-4 hover:border-[var(--color-accent)] group transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed bg-[var(--color-surface-1)] hover:bg-[var(--color-surface-2)] flex flex-col justify-between gap-2"
          >
            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-1.5">
                  {getIcon(sample.expected)}
                  <span
                    className="font-mono text-[11px] font-semibold"
                    style={{ color: sample.color }}
                  >
                    {sample.tag}
                  </span>
                </div>
                <ArrowRight className="w-3.5 h-3.5 text-[var(--color-text-faint)] group-hover:text-white group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-xs font-medium text-[var(--color-text)] line-clamp-1 mb-1">
                {sample.question}
              </p>
            </div>
            <p className="text-[11px] text-[var(--color-text-muted)] line-clamp-1">
              {sample.rationale}
            </p>
          </button>
        ))}
      </div>
    </div>
  );
}
