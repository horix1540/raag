"use client";

import { useState, useEffect, useRef } from "react";
import { TopBar } from "@/components/TopBar";
import { Sidebar } from "@/components/Sidebar";
import { DiagnosticSamples } from "@/components/DiagnosticSamples";
import { QueryInput } from "@/components/QueryInput";
import { VerificationRail, DEFAULT_STAGES, type StageInfo } from "@/components/VerificationRail";
import { VerdictBanner } from "@/components/VerdictBanner";
import { KPICards } from "@/components/KPICards";
import { SystemResponse } from "@/components/SystemResponse";
import { VerificationInspector } from "@/components/VerificationInspector";
import { ResultTabs } from "@/components/ResultTabs";
import { SideBySideView } from "@/components/SideBySideView";
import { DocumentPreviewPane } from "@/components/DocumentPreviewPane";
import { Shield, CheckCircle, Cpu, AlertTriangle, RefreshCw } from "lucide-react";
import type {
  ExecutionArm,
  PipelineResult,
  SideBySideResult,
  SystemConfig,
  CorpusStatus,
  HealthStatus,
} from "@/types/api";
import { checkHealth, getConfig, getCorpus, runQuery, streamQuery } from "@/lib/api";

export default function StudioPage() {
  const [arm, setArm] = useState<ExecutionArm>("guarded");
  const [config, setConfig] = useState<SystemConfig | null>(null);
  const [corpus, setCorpus] = useState<CorpusStatus | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);

  const [question, setQuestion] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [stages, setStages] = useState<StageInfo[]>(DEFAULT_STAGES);
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [sideBySideResult, setSideBySideResult] = useState<SideBySideResult | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  const handleSelectFile = (filename: string | null) => {
    setSelectedFile(filename);
    if (filename) {
      setTimeout(() => {
        previewRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 60);
    }
  };

  const loadInitialMetadata = async (retry = true) => {
    const results = await Promise.allSettled([
      getConfig(),
      getCorpus(),
      checkHealth(false),
    ]);

    let anyFailed = false;
    let lastMsg = "";

    if (results[0].status === "fulfilled") {
      setConfig(results[0].value);
    } else {
      anyFailed = true;
      lastMsg = results[0].reason instanceof Error ? results[0].reason.message : String(results[0].reason);
    }

    if (results[1].status === "fulfilled") {
      setCorpus(results[1].value);
    } else {
      anyFailed = true;
      lastMsg = results[1].reason instanceof Error ? results[1].reason.message : String(results[1].reason);
    }

    if (results[2].status === "fulfilled") {
      setHealth(results[2].value);
    } else {
      anyFailed = true;
      lastMsg = results[2].reason instanceof Error ? results[2].reason.message : String(results[2].reason);
    }

    if (!anyFailed) {
      setApiError(null);
      return;
    }

    if (retry) {
      setTimeout(() => {
        void loadInitialMetadata(false);
      }, 1500);
      return;
    }

    console.warn("Backend API unreachable during initialization:", lastMsg);
    setApiError(
      `Backend API is unavailable (${lastMsg}). Ensure FastAPI is running on port 8000 (python run_web.py).`
    );
  };

  // Load initial config, corpus, and health status (without burning an LLM token)
  useEffect(() => {
    void loadInitialMetadata(true);
  }, []);

  const handleExecuteQuery = async (queryText: string) => {
    setQuestion(queryText);
    setIsLoading(true);
    setResult(null);
    setSideBySideResult(null);
    setApiError(null);

    // Reset stages to running
    setStages(DEFAULT_STAGES.map((s) => ({ ...s, status: "idle", latency_ms: undefined })));

    if (arm === "side_by_side") {
      try {
        const res = (await runQuery({
          question: queryText,
          arm: "side_by_side",
          top_k: config?.active.top_k,
          collection: config?.collection_name,
        })) as SideBySideResult;
        setSideBySideResult(res);
        setResult(res.guarded);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        console.warn("Side-by-side run failed:", msg);
        setApiError(`Query failed: ${msg}`);
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // Stream stages via SSE for real-time fact-checking animation
    streamQuery(
      {
        question: queryText,
        arm,
        top_k: config?.active.top_k,
        collection: config?.collection_name,
      },
      (eventType, data) => {
        const stageId = data.stage as string;
        setStages((prev) =>
          prev.map((s) => {
            if (s.id === stageId) {
              return {
                ...s,
                status: (data.status as any) || (eventType === "stage_start" ? "running" : "completed"),
                latency_ms: data.latency_ms as number | undefined,
                metric: data.score != null ? `Score: ${(data.score as number).toFixed(3)}` : s.metric,
              };
            }
            return s;
          })
        );
      },
      (finalResult) => {
        setResult(finalResult);
        setIsLoading(false);
      },
      (err) => {
        console.warn("Streaming error:", err.message);
        setApiError(`Pipeline stream failed: ${err.message}`);
        setIsLoading(false);
      }
    );
  };

  const activeThresholds = config?.active ?? {
    gate_a_threshold: 0.45,
    gate_b_threshold: 0.25,
    composite_threshold: 0.33,
    top_k: 5,
    nli_premise: "both",
    nli_hypothesis: "claim",
    weights: [0.4, 0.6],
    contradiction_cap: 0.15,
    contradiction_margin: 0.3,
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      <TopBar
        health={health}
        passageCount={corpus?.passage_count}
        activeArm={arm.toUpperCase()}
      />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row">
        {/* Left Sidebar */}
        <Sidebar
          arm={arm}
          onArmChange={setArm}
          config={config}
          onConfigChange={setConfig}
          corpus={corpus}
          onCorpusChange={setCorpus}
          selectedFile={selectedFile}
          onSelectFile={handleSelectFile}
        />

        {/* Main Content Area */}
        <main className="flex-1 py-5 lg:py-6 lg:pl-6 space-y-6 overflow-y-auto">
          {apiError && (
            <div className="p-3.5 rounded-xl bg-[rgba(248,113,113,0.1)] border border-[rgba(248,113,113,0.3)] flex items-center justify-between gap-3 text-xs text-[var(--color-fail)]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{apiError}</span>
              </div>
              <button
                type="button"
                onClick={() => void loadInitialMetadata(false)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-[rgba(248,113,113,0.15)] hover:bg-[rgba(248,113,113,0.25)] font-semibold shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Diagnostic Sample Queries */}
          <DiagnosticSamples
            onSelect={(q) => {
              setQuestion(q);
              handleExecuteQuery(q);
            }}
            disabled={isLoading}
          />

          {/* Command Bar Query Input */}
          <QueryInput
            value={question}
            onChange={setQuestion}
            onSubmit={handleExecuteQuery}
            isLoading={isLoading}
          />

          {/* 5-Stage Live Verification Rail */}
          <VerificationRail stages={stages} isStreaming={isLoading} />

          {/* Result Area */}
          {result ? (
            arm === "side_by_side" && sideBySideResult ? (
              <SideBySideView
                guarded={sideBySideResult.guarded}
                baseline={sideBySideResult.baseline}
              />
            ) : (
              <div className="space-y-6">
                {/* 62 / 38 Split Layout */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left Column (62%): Verdict, KPIs, Answer, Withheld Drawer */}
                  <div className="lg:col-span-7 space-y-4">
                    <VerdictBanner
                      verdict={result.confidence.verdict}
                      explanation={result.confidence.explanation}
                      arm={arm}
                      composite={result.confidence.composite}
                    />

                    <KPICards
                      confidence={result.confidence}
                      totalMs={result.total_ms}
                      gateAThreshold={activeThresholds.gate_a_threshold}
                      gateBThreshold={activeThresholds.gate_b_threshold}
                      compositeThreshold={activeThresholds.composite_threshold}
                    />

                    <SystemResponse
                      result={result}
                      provider={config?.provider ?? "gemini"}
                      model={config?.generator_model ?? "gemini-2.5-flash"}
                      arm={arm}
                    />
                  </div>

                  {/* Right Column (38%): Verification Inspector sticky rail */}
                  <div className="lg:col-span-5">
                    <VerificationInspector
                      confidence={result.confidence}
                      timings={{
                        retrieval_ms: result.retrieval_ms,
                        gate_a_ms: result.confidence.gate_a.latency_ms,
                        generate_ms: result.generation?.latency_ms,
                        gate_b_ms: result.confidence.gate_b?.latency_ms,
                        total_ms: result.total_ms,
                      }}
                      gateAThreshold={activeThresholds.gate_a_threshold}
                      gateBThreshold={activeThresholds.gate_b_threshold}
                      compositeThreshold={activeThresholds.composite_threshold}
                    />
                  </div>
                </div>

                {/* Underline Tabs below Result Area */}
                <ResultTabs
                  result={result}
                  gateAThreshold={activeThresholds.gate_a_threshold}
                  gateBThreshold={activeThresholds.gate_b_threshold}
                  compositeThreshold={activeThresholds.composite_threshold}
                  nliPremise={activeThresholds.nli_premise}
                  nliHypothesis={activeThresholds.nli_hypothesis}
                />
              </div>
            )
          ) : (
            /* Intro state when no query has run yet */
            <div className="space-y-3 pt-1">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-faint)]">
                Two-Gate Selective Prediction Architecture
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="ink-card p-5 bg-[var(--color-surface-1)] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-pass)]">
                    <Shield className="w-4 h-4" />
                    <span>1 · Pre-Generation Gate A</span>
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                    Evaluates query-passage cross-encoder relevance (<code className="text-white font-mono">ms-marco-MiniLM</code>) before invoking the LLM. Out-of-scope queries abstain in ~15 ms with 0 tokens spent.
                  </p>
                </div>

                <div className="ink-card p-5 bg-[var(--color-surface-1)] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-accent)]">
                    <Cpu className="w-4 h-4" />
                    <span>2 · Post-Generation Gate B v2</span>
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                    Splits generated answer into atomic claims and tests NLI entailment against passages + 3-sentence windows using <code className="text-white font-mono">DeBERTa-v3</code>.
                  </p>
                </div>

                <div className="ink-card p-5 bg-[var(--color-surface-1)] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[var(--color-warn)]">
                    <CheckCircle className="w-4 h-4" />
                    <span>3 · Harmonic Composite & Veto</span>
                  </div>
                  <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                    Combines Gate A (0.4) and Gate B (0.6) via weighted harmonic mean <code className="text-white font-mono">1 / (0.4/A + 0.6/B)</code> and applies a hard contradiction veto (0.15 cap) on any conflict.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Document Viewer in main space beside Corpus & Document Upload */}
          {selectedFile && (
            <div ref={previewRef}>
              <DocumentPreviewPane
                filename={selectedFile}
                onClose={() => setSelectedFile(null)}
              />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
