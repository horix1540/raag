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
  FileText,
  X,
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
import { checkHealth, uploadDocuments, resetCorpus, deleteCorpusFile, updateConfig } from "@/lib/api";

interface SidebarProps {
  arm: ExecutionArm;
  onArmChange: (arm: ExecutionArm) => void;
  config: SystemConfig | null;
  onConfigChange: (newCfg: SystemConfig) => void;
  corpus: CorpusStatus | null;
  onCorpusChange: (newCorpus: CorpusStatus) => void;
  selectedFile?: string | null;
  onSelectFile?: (filename: string | null) => void;
}

export function Sidebar({
  arm,
  onArmChange,
  config,
  onConfigChange,
  corpus,
  onCorpusChange,
  selectedFile,
  onSelectFile,
}: SidebarProps) {
  const pathname = usePathname();

  // Expandable sections state
  const [openNli, setOpenNli] = useState(false);
  const [openThresholds, setOpenThresholds] = useState(false);
  const [openCorpus, setOpenCorpus] = useState(true);

  // Health check state
  const [healthLoading, setHealthLoading] = useState(false);
  const [healthMsg, setHealthMsg] = useState<{ ok: boolean; text: string } | null>(null);

  // Uploading state
  const [uploadLoading, setUploadLoading] = useState(false);
  const [deletingFile, setDeletingFile] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<{ ok: boolean; text: string } | null>(null);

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
      const res = await checkHealth(true);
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
      console.warn("Config update failed:", err);
    }
  };

  const handleResetThresholds = async () => {
    try {
      const updated = await updateConfig({ reset_to_defaults: true });
      onConfigChange(updated);
    } catch (err) {
      console.warn("Reset failed:", err);
    }
  };

  const processFiles = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (!incoming.length) return;

    const supported = incoming.filter((f) => /\.(pdf|docx|md|txt)$/i.test(f.name));
    if (!supported.length) {
      setUploadStatus({
        ok: false,
        text: "Unsupported file type. Please choose .pdf, .docx, .md, or .txt files.",
      });
      return;
    }

    const prevCount = corpus?.passage_count ?? 0;
    setUploadLoading(true);
    setUploadStatus(null);
    try {
      const updatedCorpus = await uploadDocuments(supported);
      onCorpusChange(updatedCorpus);
      const added = updatedCorpus.passage_count - prevCount;
      const deltaNote =
        added > 0
          ? ` (+${added} passage${added === 1 ? "" : "s"})`
          : " (if scanned PDF, note image-only pages have no selectable text)";
      setUploadStatus({
        ok: true,
        text: `Indexed ${supported.length} file(s) · ${updatedCorpus.passage_count} total passages${deltaNote}.`,
      });
    } catch (err) {
      setUploadStatus({
        ok: false,
        text: `Ingest failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setUploadLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length) {
      await processFiles(files);
    }
    e.target.value = "";
  };

  const handleRebuildIndex = async () => {
    setUploadLoading(true);
    setUploadStatus(null);
    try {
      const updatedCorpus = await resetCorpus();
      onCorpusChange(updatedCorpus);
      setUploadStatus({
        ok: true,
        text: `Rebuilt index · ${updatedCorpus.passage_count} passages in '${updatedCorpus.collection_name}'.`,
      });
    } catch (err) {
      setUploadStatus({
        ok: false,
        text: `Rebuild failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setUploadLoading(false);
    }
  };

  const handleDeleteFile = async (filename: string) => {
    setDeletingFile(filename);
    setUploadStatus(null);
    try {
      const updatedCorpus = await deleteCorpusFile(filename);
      onCorpusChange(updatedCorpus);
      if (selectedFile === filename) {
        onSelectFile?.(null);
      }
      setUploadStatus({
        ok: true,
        text: `Removed '${filename}' · ${updatedCorpus.passage_count} total passages remaining.`,
      });
    } catch (err) {
      setUploadStatus({
        ok: false,
        text: `Remove failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    } finally {
      setDeletingFile(null);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
  };

  return (
    <aside className="w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-[var(--color-border)] bg-[var(--color-surface-1)] py-5 px-4 lg:py-6 lg:pl-0 lg:pr-6 space-y-6 text-xs">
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

            <label
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (!uploadLoading) setIsDragging(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragging(false);
                if (!uploadLoading && e.dataTransfer.files?.length) {
                  void processFiles(e.dataTransfer.files);
                }
              }}
              className={`flex flex-col items-center justify-center p-4 border border-dashed rounded-lg cursor-pointer transition-all ${
                isDragging
                  ? "border-[var(--color-accent)] bg-[rgba(124,140,255,0.12)]"
                  : "border-[var(--color-border)] hover:border-[var(--color-accent)] bg-[var(--color-surface-3)] hover:bg-[var(--color-surface-2)]"
              }`}
            >
              <Upload className="w-5 h-5 text-[var(--color-accent)] mb-1" />
              <span className="text-[11px] font-semibold text-white">
                {isDragging ? "Drop files to ingest" : "Click or drag files to index"}
              </span>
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
                <span>Uploading, chunking &amp; embedding into ChromaDB...</span>
              </div>
            )}

            {uploadStatus && (
              <div
                className={`p-2 rounded text-[11px] font-mono flex items-start gap-1.5 border ${
                  uploadStatus.ok
                    ? "bg-[rgba(52,211,153,0.1)] text-[var(--color-pass)] border-[rgba(52,211,153,0.25)]"
                    : "bg-[rgba(248,113,113,0.1)] text-[var(--color-fail)] border-[rgba(248,113,113,0.25)]"
                }`}
              >
                {uploadStatus.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                )}
                <span className="break-words">{uploadStatus.text}</span>
              </div>
            )}

            {corpus === null ? (
              <div className="flex items-center gap-1.5 text-[11px] font-mono text-[var(--color-text-muted)] py-1">
                <Loader2 className="w-3 h-3 animate-spin text-[var(--color-accent)]" />
                <span>Loading source files...</span>
              </div>
            ) : corpus.files && corpus.files.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-faint)] block">
                  Source Files ({corpus.files.length})
                </span>
                <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                  {corpus.files.map((f) => {
                    const isDeleting = deletingFile === f.filename;
                    const isSelected = selectedFile === f.filename;
                    return (
                      <div
                        key={f.filename}
                        className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded text-[10px] font-mono group border transition-colors ${
                          isSelected
                            ? "bg-[rgba(124,140,255,0.14)] border-[var(--color-accent)]"
                            : "bg-[var(--color-surface-3)] border-transparent hover:border-[var(--color-border-strong)]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectFile?.(isSelected ? null : f.filename)}
                          className="flex items-center gap-1.5 min-w-0 flex-1 text-left text-[var(--color-text)] hover:text-white cursor-pointer"
                          title={`Click to preview ${f.filename}`}
                        >
                          <FileText className="w-3 h-3 text-[var(--color-accent)] shrink-0" />
                          <span className="truncate">{f.filename}</span>
                        </button>
                        <span className="text-[var(--color-text-faint)] shrink-0">
                          {formatBytes(f.size_bytes)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFile(f.filename)}
                          disabled={uploadLoading || Boolean(deletingFile)}
                          aria-label={`Remove ${f.filename}`}
                          title={`Remove ${f.filename}`}
                          className="p-0.5 rounded text-[var(--color-text-faint)] hover:text-[var(--color-fail)] hover:bg-[rgba(248,113,113,0.14)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                        >
                          {isDeleting ? (
                            <Loader2 className="w-3 h-3 animate-spin text-[var(--color-fail)]" />
                          ) : (
                            <X className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-[11px] font-mono text-[var(--color-text-faint)]">
                No documents staged in data/raw/ yet.
              </div>
            )}

            <div className="pt-2 border-t border-[var(--color-border)] flex items-center justify-between font-mono text-[11px]">
              <span className="text-[var(--color-text-muted)]">Indexed Passages:</span>
              <span className="text-[var(--color-pass)] font-bold">{corpus?.passage_count ?? "--"}</span>
            </div>

            <button
              type="button"
              onClick={handleRebuildIndex}
              disabled={uploadLoading}
              className="w-full py-1.5 px-3 rounded bg-[var(--color-surface-3)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-white text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Rebuild Index</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
