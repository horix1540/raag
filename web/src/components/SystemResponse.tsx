"use client";

import { useState } from "react";
import { FileText, Eye, EyeOff, Bot } from "lucide-react";
import type { PipelineResult } from "@/types/api";

interface SystemResponseProps {
  result: PipelineResult;
  provider: string;
  model: string;
  arm?: string;
  onSelectCitation?: (refIndex: number) => void;
}

export function SystemResponse({
  result,
  provider,
  model,
  arm,
  onSelectCitation,
}: SystemResponseProps) {
  const [showWithheld, setShowWithheld] = useState(false);
  const isAbstained = result.confidence.abstained;
  const hasSuppressedDraft =
    isAbstained &&
    Boolean(result.answer) &&
    arm !== "baseline" &&
    arm !== "prompt_only";

  // Format inline citations [1], [2] into interactive reference pills
  const renderFormattedAnswer = (text: string) => {
    if (!text) return <span className="text-[var(--color-text-muted)] italic">No response generated.</span>;

    const parts = text.split(/(\[\d+(?:\s*,\s*\d+)*\])/g);
    return (
      <div className="space-y-3 leading-relaxed text-sm text-[var(--color-text)]">
        {text.split("\n\n").map((paragraph, pIdx) => (
          <p key={pIdx}>
            {paragraph.split(/(\[\d+(?:\s*,\s*\d+)*\])/g).map((seg, sIdx) => {
              const match = seg.match(/^\[(.*)\]$/);
              if (match) {
                const nums = match[1].split(",").map((n) => parseInt(n.trim(), 10));
                return (
                  <span key={sIdx} className="inline-flex gap-1 mx-1">
                    {nums.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => onSelectCitation?.(num)}
                        title={`Jump to Source Reference ${num}`}
                        className="inline-flex items-center px-1.5 py-0.2 rounded text-[11px] font-mono font-semibold bg-[rgba(124,140,255,0.15)] text-[var(--color-accent)] border border-[rgba(124,140,255,0.3)] hover:bg-[var(--color-accent)] hover:text-[#0B0D12] transition-colors cursor-pointer"
                      >
                        Ref {num}
                      </button>
                    ))}
                  </span>
                );
              }
              return seg;
            })}
          </p>
        ))}
      </div>
    );
  };

  return (
    <div className="ink-card p-5 bg-[var(--color-surface-1)] space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between pb-3.5 border-b border-[var(--color-border)] text-xs">
        <div className="flex items-center gap-2 font-semibold text-[var(--color-text-faint)] uppercase tracking-wider">
          <FileText className="w-4 h-4 text-[var(--color-text-muted)]" />
          <span>System Response</span>
        </div>

        <div className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--color-text-muted)]">
          <Bot className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          <span>
            Model: <strong className="text-[var(--color-text)]">{provider}:{model}</strong>
          </span>
        </div>
      </div>

      {/* Answer Body */}
      <div className="py-1">
        {renderFormattedAnswer(result.displayed_answer)}
      </div>

      {/* Withheld Draft Expander (Suppressed by Gate B) */}
      {hasSuppressedDraft && (
        <div className="pt-3 border-t border-[var(--color-border)]">
          <button
            type="button"
            onClick={() => setShowWithheld(!showWithheld)}
            className="flex items-center justify-between w-full px-3 py-2 rounded-lg bg-[rgba(248,113,113,0.08)] border border-[rgba(248,113,113,0.2)] text-xs text-[var(--color-fail)] hover:bg-[rgba(248,113,113,0.15)] transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2 font-semibold">
              {showWithheld ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>Inspect Withheld LLM Draft (Suppressed by Gate B)</span>
            </div>
            <span className="font-mono text-[10px] uppercase">
              {showWithheld ? "Hide Draft" : "View Suppressed Draft"}
            </span>
          </button>

          {showWithheld && (
            <div className="mt-2.5 p-3.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] space-y-2">
              <p className="text-[11px] text-[var(--color-text-muted)]">
                The generator produced this draft, but Gate B detected unsupported or contradicted claims and withheld it from reaching the user:
              </p>
              <div className="p-2.5 rounded bg-[var(--color-surface-3)] font-mono text-xs text-[var(--color-text-muted)] leading-relaxed whitespace-pre-wrap">
                {result.answer}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
