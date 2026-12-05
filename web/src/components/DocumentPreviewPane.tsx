"use client";

import { useState, useEffect } from "react";
import { FileText, X, ExternalLink, Copy, Check, Loader2, Eye, AlignLeft, AlertTriangle } from "lucide-react";
import type { CorpusFilePreview } from "@/types/api";
import { getCorpusFilePreview, getCorpusFileRawUrl } from "@/lib/api";

interface DocumentPreviewPaneProps {
  filename: string;
  onClose: () => void;
}

export function DocumentPreviewPane({ filename, onClose }: DocumentPreviewPaneProps) {
  const [preview, setPreview] = useState<CorpusFilePreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"pdf" | "text">("pdf");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    getCorpusFilePreview(filename)
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        setViewMode(data.is_pdf ? "pdf" : "text");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filename]);

  const formatBytes = (bytes: number) => {
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${bytes} B`;
  };

  const handleCopyText = async () => {
    if (!preview?.extracted_text) return;
    try {
      await navigator.clipboard.writeText(preview.extracted_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const rawUrl = getCorpusFileRawUrl(filename);

  return (
    <section
      aria-label="Document Preview"
      className="ink-card bg-[var(--color-surface-1)] overflow-hidden"
    >
      {/* Header Bar */}
      <div className="px-4 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface-2)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[rgba(124,140,255,0.14)] border border-[rgba(124,140,255,0.28)] flex items-center justify-center text-[var(--color-accent)] shrink-0">
            <FileText className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-semibold text-white truncate" title={filename}>
                {filename}
              </h3>
              {preview && (
                <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[var(--color-surface-3)] border border-[var(--color-border)] text-[var(--color-accent)]">
                  {preview.extension}
                </span>
              )}
            </div>
            {preview && (
              <div className="text-[10px] font-mono text-[var(--color-text-muted)]">
                {formatBytes(preview.size_bytes)} · {preview.page_count}{" "}
                {preview.is_pdf ? "text page(s)" : "section(s)"} ·{" "}
                {preview.total_chars.toLocaleString()} chars extracted
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          {preview?.is_pdf && (
            <div className="flex items-center rounded-lg bg-[var(--color-surface-3)] border border-[var(--color-border)] p-0.5 font-mono text-[11px]">
              <button
                type="button"
                onClick={() => setViewMode("pdf")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === "pdf"
                    ? "bg-[var(--color-accent)] text-[#0B0D12] font-semibold"
                    : "text-[var(--color-text-muted)] hover:text-white"
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>PDF View</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("text")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                  viewMode === "text"
                    ? "bg-[var(--color-accent)] text-[#0B0D12] font-semibold"
                    : "text-[var(--color-text-muted)] hover:text-white"
                }`}
              >
                <AlignLeft className="w-3 h-3" />
                <span>RAG Text</span>
              </button>
            </div>
          )}

          {preview?.extracted_text && (
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-surface-3)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[11px] text-[var(--color-text-muted)] hover:text-white transition-colors cursor-pointer"
              title="Copy extracted text"
            >
              {copied ? <Check className="w-3 h-3 text-[var(--color-pass)]" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          )}

          <a
            href={rawUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[var(--color-surface-3)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[11px] text-[var(--color-text-muted)] hover:text-white transition-colors"
            title="Open document in new tab"
          >
            <ExternalLink className="w-3 h-3" />
            <span className="hidden sm:inline">Open</span>
          </a>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close document viewer"
            title="Close document viewer"
            className="p-1.5 rounded-lg bg-[var(--color-surface-3)] border border-[var(--color-border)] hover:border-[var(--color-border-strong)] text-[var(--color-text-muted)] hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4">
        {loading ? (
          <div className="h-64 flex items-center justify-center gap-2 text-xs text-[var(--color-text-muted)]">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--color-accent)]" />
            <span>Loading document preview...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-lg bg-[rgba(248,113,113,0.1)] border border-[rgba(248,113,113,0.25)] flex items-center gap-2 text-xs text-[var(--color-fail)]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Failed to load document: {error}</span>
          </div>
        ) : preview?.is_pdf && viewMode === "pdf" ? (
          <div className="rounded-lg overflow-hidden border border-[var(--color-border)] bg-[#171B24]">
            <iframe
              src={rawUrl}
              title={filename}
              className="w-full h-[540px] bg-white"
            />
          </div>
        ) : preview?.extracted_text ? (
          <pre className="max-h-[540px] overflow-y-auto p-4 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] font-mono text-xs text-[var(--color-text)] leading-relaxed whitespace-pre-wrap break-words">
            {preview.extracted_text}
          </pre>
        ) : (
          <div className="p-4 rounded-lg bg-[rgba(251,191,36,0.1)] border border-[rgba(251,191,36,0.25)] text-xs text-[var(--color-warn)] space-y-1">
            <div className="font-semibold">No selectable text extracted</div>
            <p className="text-[var(--color-text-muted)]">
              This file appears to contain scanned images or empty pages. Switch to PDF View to inspect the visual pages.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
