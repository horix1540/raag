"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Shield,
  BookOpen,
  BarChart3,
  Sliders,
  Upload,
  RotateCcw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Cpu,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import type {
  ExecutionArm,
  Provider,
  VerifierScorer,
  NliPremise,
  NliHypothesis,
  SystemConfig,
  CorpusStatus,
} from "@/types/api";
import { checkHealth, uploadDocuments, resetCorpus, updateConfig } from "@/lib/api";

interface SidebarProps {
  arm: ExecutionArm;
  onArmChange: (arm: ExecutionArm) => void;
  config: SystemConfig | null;
  onConfigChange: (newCfg: SystemConfig) => void;
  corpus: CorpusStatus | null;
  onCorpusChange: (newCorpus: CorpusStatus) => void;
}

export function Sidebar({
  arm,
  onArmChange,
  config,
  onConfigChange,
  corpus,
  onCorpusChange,
}: SidebarProps) {
  const pathname = usePathname();

  // Expandable sections state
  const [openNli, setOpenNli] = useState(false);
  const [openThresholds, setOpenThresholds] = useState(false);
  const [openCorpus, setOpenCorpus] = useState(false);

  // Health check state
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthMsg, setHealthMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Uploading state
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);

  const activeThresholds = config?.active ?? {
    gate_a_threshold: 0.45,
    gate_b_threshold: 0.25,
    composite_threshold: 0.33,
    top_k: 5,
    nli_premise: "both" as NliPremise,
    nli_hypothesis: "claim" as NliHypothesis,
    weights: [0.4, 0.6],
    contradiction_cap: 0.15,
    contradiction_margin: 0.3,
  };

  const handleTestConnection = async () => {
    setHealthLoading(true);
    setHealthMsg(null);
    try {
      const res = await checkHealth();
      setHealthMsg({ ok: res.llm_connected, text: res.llm_message });
    } catch (err) {
      setHealthMsg({ ok: false, text: String(err) });
    } finally {
      setHealthLoading(false);
    }
  };

  const handleThresholdChange = async (key: string, val: number | string) => {
    try {
      const updated = await updateConfig({ [key]: val });
      onConfigChange(updated);
    } catch (err) {
      console.error("Config update failed:", err);
    }
  };

  const handleResetThresholds = async () => {
    try {
      const updated = await updateConfig({ reset_to_defaults: true });
      onConfigChange(updated);
    } catch (err) {
      console.error("Reset failed:", err);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || !files.length) return;

    setUploadLoading(true);
    setUploadMsg(null);
    try {
      const updatedCorpus = await uploadDocuments(files);
      onCorpusChange(updatedCorpus);
      setUploadMsg(`Indexed ${files.length} file(s) into '${updatedCorpus.collection_name}'.`);
    } catch (err) {
      setUploadMsg(`Ingest failed: ${err}`);
    } finally {
      setUploadLoading(false);
    }
  };

  return (
    <aside className="w-full lg:w-72 shrink-0 border-r border-[var(--color-border)] bg-[var(--color-surface-1)] p-4 space-y-6 text-xs">
      {/* Navigation Section */}
      <div className="space-y-1.5">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)] mb-2">
          Navigation
        </div>
        {[
          { href: "/", label: "RAG Verification Studio", icon: Shield },
          { href: "/how-to-use", label: "Architecture & Viva Guide", icon: BookOpen },
          { href: "/dashboard", label: "Telemetry & Audit Dashboard", icon: BarChart3 },
        ].map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-2 px-3 py-2 rounded-lg font-medium transition-all ${
                active
                  ? "bg-[var(--color-surface-3)] text-white border border-[var(--color-border-strong)]"
                  : "text-[var(--color-text-muted)] hover:text-white hover:bg-[var(--color-surface-2)]"
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </Link>
          );
        })}
      </div>

      {/* Execution Arm Section */}
      <div className="space-y-2 pt-2 border-t border-[var(--color-border)]">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)]">
          Execution Arm & Mode
        </div>

        <div className="space-y-1">
          {[
            { id: "guarded", label: "Guarded (2-Gate Safety)", desc: "Enforce Gate A & Gate B" },
            { id: "prompt_only", label: "Prompt-Only (No Gates · H3)", desc: "Abstention prompt alone" },
            { id: "baseline", label: "Baseline Control (Unguarded)", desc: "Standard RAG baseline" },
            { id: "side_by_side", label: "Side-by-Side (Guarded vs Base)", desc: "Dual-arm comparison" },
          ].map(({ id, label, desc }) => (
            <label
              key={id}
              className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-all ${
                arm === id
                  ? "border-[var(--color-accent)] bg-[rgba(124,140,255,0.08)] text-white"
                  : "border-transparent hover:bg-[var(--color-surface-2)] text-[var(--color-text-muted)]"
              }`}
            >
              <input
                type="radio"
                name="execution_arm"
                value={id}
                checked={arm === id}
                onChange={() => onArmChange(id as ExecutionArm)}
                className="mt-0.5 accent-[var(--color-accent)]"
              />
              <div className="space-y-0.5">
                <div className="font-semibold text-xs leading-none">{label}</div>
                <div className="text-[10px] text-[var(--color-text-faint)]">{desc}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Model & Gate Backends */}
      <div className="space-y-3 pt-2 border-t border-[var(--color-border)]">
        <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-faint)]">
          Model & Gate Backends
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] text-[var(--color-text-muted)]">Generator LLM Provider</label>
          <select
            value={config?.provider ?? "gemini"}
            onChange={(e) => handleThresholdChange("provider", e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] text-white focus:outline-none focus:border-[var(--color-accent)]"
          >
            <option value="gemini">gemini (Google GenAI)</option>
            <option value="groq">groq (Llama 3.3)</option>
            <option value="ollama">ollama (Local)</option>
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] text-[var(--color-text-muted)]">Confidence Verifier Backend</label>
          <select
            value={config?.scorer ?? "nli"}
            onChange={(e) => handleThresholdChange("scorer", e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] text-white focus:outline-none focus:border-[var(--color-accent)]"
          >
            <option value="nli">nli (Local cross-encoders)</option>
            <option value="llm">llm (DeepEval Judge)</option>
            <option value="both">both (Run & compare)</option>
          </select>
        </div>

        {/* Test Connection Button */}
        <button
          type="button"
          onClick={handleTestConnection}
          disabled={healthLoading}
          className="w-full py-1.5 px-3 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-text)] font-medium flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
        >
          {healthLoading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Cpu className="w-3.5 h-3.5 text-[var(--color-accent)]" />
          )}
          <span>Test LLM Connection</span>
        </button>

        {healthMsg && (
          <div
            className={`p-2 rounded text-[11px] flex items-start gap-1.5 ${
              healthMsg.ok
                ? "bg-[rgba(52,211,153,0.1)] text-[var(--color-pass)] border border-[rgba(52,211,153,0.25)]"
                : "bg-[rgba(248,113,113,0.1)] text-[var(--color-fail)] border border-[rgba(248,113,113,0.25)]"
            }`}
          >
            {healthMsg.ok ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
            <span className="line-clamp-2">{healthMsg.text}</span>
          </div>
        )}
      </div>

      {/* Expander 1: NLI Granularity & Hypotheses (M5) */}
      <div className="pt-2 border-t border-[var(--color-border)]">
        <button
          type="button"
          onClick={() => setOpenNli(!openNli)}
          className="flex items-center justify-between w-full py-1 text-left font-semibold text-[var(--color-text-muted)] hover:text-white transition-colors cursor-pointer"
        >
          <span>NLI Granularity & Hypotheses (M5)</span>
          {openNli ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {openNli && (
          <div className="mt-2.5 space-y-3 p-3 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)]">
            <div className="space-y-1">
              <label className="text-[11px] text-[var(--color-text-muted)]">Premise Granularity</label>
              <select
                value={activeThresholds.nli_premise}
                onChange={(e) => handleThresholdChange("nli_premise", e.target.value)}
                className="w-full px-2 py-1 rounded bg-[var(--color-surface-3)] border border-[var(--color-border)] text-white focus:outline-none"
              >
                <option value="both">both (Passages + 3-sent windows)</option>
                <option value="multi_hop">multi_hop (Adds top-2 pairs)</option>
                <option value="window">window (3-sent windows only)</option>
                <option value="passage">passage (v1 whole passage)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-[var(--color-text-muted)]">Hypothesis Construction</label>
              <select
                value={activeThresholds.nli_hypothesis}
                onChange={(e) => handleThresholdChange("nli_hypothesis", e.target.value)}
                className="w-full px-2 py-1 rounded bg-[var(--color-surface-3)] border border-[var(--color-border)] text-white focus:outline-none"
              >
                <option value="claim">claim (v1 raw sentence)</option>
                <option value="claim_clean">claim_clean (Strips [1] citations)</option>
                <option value="qa_short">qa_short (Prefixes Q on short claims)</option>
                <option value="qa">qa (Prefixes question always)</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Expander 2: Calibrated Gate Thresholds */}
      <div className="pt-2 border-t border-[var(--color-border)]">
        <button
          type="button"
          onClick={() => setOpenThresholds(!openThresholds)}
          className="flex items-center justify-between w-full py-1 text-left font-semibold text-[var(--color-text-muted)] hover:text-white transition-colors cursor-pointer"
        >
          <span>Calibrated Gate Thresholds</span>
          {openThresholds ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {openThresholds && (
          <div className="mt-2.5 space-y-3.5 p-3 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] font-mono">
            {/* Gate A Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--color-text-muted)]">Gate A · Relevance</span>
                <span className="text-[var(--color-pass)] font-bold">{activeThresholds.gate_a_threshold.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={activeThresholds.gate_a_threshold}
                onChange={(e) => handleThresholdChange("gate_a_threshold", parseFloat(e.target.value))}
                className="w-full accent-[var(--color-accent)]"
              />
            </div>

            {/* Gate B Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--color-text-muted)]">Gate B · Groundedness</span>
                <span className="text-[var(--color-pass)] font-bold">{activeThresholds.gate_b_threshold.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={activeThresholds.gate_b_threshold}
                onChange={(e) => handleThresholdChange("gate_b_threshold", parseFloat(e.target.value))}
                className="w-full accent-[var(--color-accent)]"
              />
            </div>

            {/* Composite Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--color-text-muted)]">Composite Warning</span>
                <span className="text-[var(--color-warn)] font-bold">{activeThresholds.composite_threshold.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={activeThresholds.composite_threshold}
                onChange={(e) => handleThresholdChange("composite_threshold", parseFloat(e.target.value))}
                className="w-full accent-[var(--color-accent)]"
              />
            </div>

            {/* Top-K Slider */}
            <div className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--color-text-muted)]">Top-K Passages</span>
                <span className="text-white font-bold">{activeThresholds.top_k}</span>
              </div>
              <input
                type="range"
                min="1"
                max="12"
                step="1"
                value={activeThresholds.top_k}
                onChange={(e) => handleThresholdChange("top_k", parseInt(e.target.value, 10))}
                className="w-full accent-[var(--color-accent)]"
              />
            </div>

            <button
              type="button"
              onClick={handleResetThresholds}
              className="w-full py-1.5 px-3 rounded bg-[var(--color-surface-3)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-white font-sans text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset to calibrated defaults</span>
            </button>
          </div>
        )}
      </div>

      {/* Expander 3: Corpus & Document Upload */}
      <div className="pt-2 border-t border-[var(--color-border)]">
        <button
          type="button"
          onClick={() => setOpenCorpus(!openCorpus)}
          className="flex items-center justify-between w-full py-1 text-left font-semibold text-[var(--color-text-muted)] hover:text-white transition-colors cursor-pointer"
        >
          <span>Corpus & Document Upload</span>
          {openCorpus ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {openCorpus && (
          <div className="mt-2.5 space-y-3 p-3 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)]">
            <p className="text-[11px] text-[var(--color-text-muted)]">
              Upload PDF, DOCX, MD, or TXT documents to <code className="text-white font-mono">data/raw/</code> and rebuild index:
            </p>

            <label className="flex flex-col items-center justify-center p-4 border border-dashed border-[var(--color-border)] hover:border-[var(--color-accent)] rounded-lg cursor-pointer bg-[var(--color-surface-3)] hover:bg-[var(--color-surface-2)] transition-all">
              <Upload className="w-5 h-5 text-[var(--color-accent)] mb-1" />
              <span className="text-[11px] font-semibold text-white">Choose files to index</span>
              <span className="text-[10px] text-[var(--color-text-faint)]">.pdf, .docx, .md, .txt</span>
              <input
                type="file"
                multiple
                accept=".pdf,.docx,.md,.txt"
                onChange={handleFileUpload}
                disabled={uploadLoading}
                className="hidden"
              />
            </label>

            {uploadLoading && (
              <div className="flex items-center gap-1.5 text-xs text-[var(--color-accent)] animate-pulse">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Chunking & embedding into ChromaDB...</span>
              </div>
            )}

            {uploadMsg && (
              <p className="text-[11px] text-[var(--color-pass)] font-mono">{uploadMsg}</p>
            )}

            <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between font-mono text-[11px]">
              <span className="text-[var(--color-text-muted)]">Indexed Passages:</span>
              <span className="text-[var(--color-pass)] font-bold">{corpus?.passage_count ?? 6}</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
