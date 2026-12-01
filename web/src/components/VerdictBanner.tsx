"use client";

import { CheckCircle2, AlertTriangle, XCircle, ShieldAlert } from "lucide-react";
import type { VerdictType } from "@/types/api";

interface VerdictBannerProps {
  verdict: VerdictType;
  explanation: string;
  arm?: string;
  composite?: number;
}

export function VerdictBanner({ verdict, explanation, arm, composite }: VerdictBannerProps) {
  let title = "Verified & Answered";
  let color = "var(--color-pass)";
  let bg = "rgba(52, 211, 153, 0.12)";
  let border = "rgba(52, 211, 153, 0.3)";
  let Icon = CheckCircle2;

  if (arm === "baseline") {
    title = "Baseline Control Arm Active";
    explanation = `Baseline control arm: gates measured (Composite ${composite?.toFixed(2) ?? "--"}) but not enforced.`;
    color = "var(--color-warn)";
    bg = "rgba(251, 191, 36, 0.1)";
    border = "rgba(251, 191, 36, 0.25)";
    Icon = AlertTriangle;
  } else if (arm === "prompt_only") {
    title = verdict === "answer" ? "Prompt-Only Arm: Answered" : "Prompt-Only Arm: Self-Refusal";
    explanation = `Prompt-only arm (H3 ablation): abstention prompt active; gates measured (Composite ${composite?.toFixed(2) ?? "--"}) but unforced.`;
    color = verdict === "answer" ? "var(--color-info)" : "var(--color-fail)";
    bg = verdict === "answer" ? "rgba(96, 165, 250, 0.1)" : "rgba(248, 113, 113, 0.1)";
    border = verdict === "answer" ? "rgba(96, 165, 250, 0.25)" : "rgba(248, 113, 113, 0.25)";
    Icon = verdict === "answer" ? CheckCircle2 : XCircle;
  } else {
    switch (verdict) {
      case "answer":
        title = "Verified & Answered";
        color = "var(--color-pass)";
        bg = "rgba(52, 211, 153, 0.12)";
        border = "rgba(52, 211, 153, 0.3)";
        Icon = CheckCircle2;
        break;
      case "flag_low_confidence":
        title = "Answered · Low Confidence Warning";
        color = "var(--color-warn)";
        bg = "rgba(251, 191, 36, 0.12)";
        border = "rgba(251, 191, 36, 0.3)";
        Icon = AlertTriangle;
        break;
      case "abstain_no_context":
        title = "Abstained · Insufficient Retrieval Context (Gate A)";
        color = "var(--color-fail)";
        bg = "rgba(248, 113, 113, 0.12)";
        border = "rgba(248, 113, 113, 0.3)";
        Icon = XCircle;
        break;
      case "abstain_ungrounded":
        title = "Abstained · Ungrounded or Contradicted Answer (Gate B)";
        color = "var(--color-fail)";
        bg = "rgba(248, 113, 113, 0.12)";
        border = "rgba(248, 113, 113, 0.3)";
        Icon = ShieldAlert;
        break;
    }
  }

  return (
    <div
      className="p-4 rounded-xl border flex items-start gap-3 transition-all"
      style={{ backgroundColor: bg, borderColor: border }}
    >
      <div className="mt-0.5 shrink-0" style={{ color }}>
        <Icon className="w-5 h-5" />
      </div>

      <div className="space-y-1">
        <h3 className="text-sm font-semibold tracking-tight" style={{ color }}>
          {title}
        </h3>
        <p className="text-xs text-[var(--color-text)] leading-relaxed">
          {explanation}
        </p>
      </div>
    </div>
  );
}
