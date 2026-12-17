"use client";

import { useState } from "react";
import { TopBar } from "@/components/TopBar";
import {
  BookOpen,
  Sliders,
  HelpCircle,
  FolderOpen,
  Wrench,
  FileCode,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from "lucide-react";

export default function HowToUsePage() {
  const [activeTab, setActiveTab] = useState<
    "quick" | "telemetry" | "lab" | "viva" | "corpus" | "troubleshooting" | "glossary"
  >("quick");

  // Interactive harmonic mean simulator state
  const [gateA, setGateA] = useState(0.95);
  const [gateB, setGateB] = useState(0.05);

  const weightA = 0.4;
  const weightB = 0.6;
  const threshold = 0.33;

  const arithmetic = weightA * gateA + weightB * gateB;
  const harmonic =
    gateA > 0 && gateB > 0
      ? 1.0 / (weightA / gateA + weightB / gateB)
      : 0.0;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--color-bg)] text-[var(--color-text)]">
      <TopBar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 space-y-6">
        {/* Hero Header */}
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-accent)] uppercase tracking-wider">
            <BookOpen className="w-4 h-4" />
            <span>Architecture & Viva Guide</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white">
            Architecture, Interactive Lab & Viva Defense Guide
          </h1>
          <p className="text-xs text-[var(--color-text-muted)] leading-relaxed max-w-3xl">
            Comprehensive guide to the two-gate selective prediction architecture, live harmonic mean simulator, and audited Milestone 1–5 findings for viva defense.
          </p>
        </div>

        {/* Tab Navigation */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-[var(--color-border)] text-xs font-semibold">
          {[
            { key: "quick", label: "Quick Start" },
            { key: "telemetry", label: "Reading Telemetry & Simulator" },
            { key: "lab", label: "Diagnostic Lab" },
            { key: "viva", label: "Viva & M1–M5 Defense" },
            { key: "corpus", label: "Custom Documents" },
            { key: "troubleshooting", label: "Troubleshooting" },
            { key: "glossary", label: "Technical Glossary" },
          ].map(({ key, label }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key as typeof activeTab)}
                className={`pb-2.5 transition-all cursor-pointer relative ${
                  active ? "text-white font-bold" : "text-[var(--color-text-muted)] hover:text-white"
                }`}
              >
                <span>{label}</span>
                {active && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-[var(--color-accent)]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Quick Start */}
        {activeTab === "quick" && (
          <div className="space-y-6 text-xs leading-relaxed text-[var(--color-text)]">
            <div className="space-y-2">
              <h2 className="text-sm font-bold text-white">Why Two Gates Instead of One Post-Generation Score?</h2>
              <p className="text-[var(--color-text-muted)]">
                A conventional RAG pipeline always answers—even when vector search returns irrelevant nearest neighbours or when the LLM fabricates details from parametric memory. This system places two inline verification gates around generation and abstains whenever evidence is insufficient.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="ink-card p-4 bg-[var(--color-surface-1)] space-y-2">
                <span className="font-bold text-white text-xs block">1 · Grounded In-Scope Answer</span>
                <p className="text-[var(--color-text-muted)]">
                  Run &quot;Lists&quot; on the Studio page. Gate A passes (0.50), Gate B verifies every sentence (0.997), and harmonic composite reaches 0.714 -&gt; Verified &amp; Answered.
                </p>
              </div>

              <div className="ink-card p-4 bg-[var(--color-surface-1)] space-y-2">
                <span className="font-bold text-white text-xs block">2 · Pre-Generation Refusal (Gate A)</span>
                <p className="text-[var(--color-text-muted)]">
                  Run &quot;Out of scope&quot; (Amazon basin rainfall). Gate A scores ~0.00 (&lt; 0.45) and halts the pipeline in ~15 ms before the LLM is ever invoked (0 tokens spent).
                </p>
              </div>

              <div className="ink-card p-4 bg-[var(--color-surface-1)] space-y-2">
                <span className="font-bold text-white text-xs block">3 · Gate B v1 vs v2 Premise Windowing</span>
                <p className="text-[var(--color-text-muted)]">
                  Run &quot;False alarm&quot; and switch NLI Premise between &apos;passage&apos; (v1) and &apos;both&apos; (v2: passages + 3-sentence windows) to observe how v2 resolves long-premise neutrality without hallucination.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Reading Telemetry & Interactive Simulator */}
        {activeTab === "telemetry" && (
          <div className="space-y-6 text-xs text-[var(--color-text)]">
            {/* Interactive Weighted Harmonic Mean Simulator */}
            <div className="ink-card p-5 bg-[var(--color-surface-1)] space-y-4">
              <div className="flex items-center gap-2 font-bold text-sm text-white">
                <Sliders className="w-4 h-4 text-[var(--color-accent)]" />
                <span>Interactive Simulator: Why Weighted Harmonic Mean?</span>
              </div>
              <p className="text-[var(--color-text-muted)] leading-relaxed">
                Adjust the sliders below to compare a standard weighted arithmetic average against the pipeline&apos;s weighted harmonic mean (<code className="text-white font-mono">w_A = 0.4, w_B = 0.6</code>). Notice how an arithmetic mean lets high retrieval relevance disguise an unfaithful, hallucinated answer.
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2 font-mono">
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[var(--color-text-muted)]">Gate A Score (Retrieval Relevance)</span>
                    <span className="text-[var(--color-pass)] font-bold">{gateA.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={gateA}
                    onChange={(e) => setGateA(parseFloat(e.target.value))}
                    className="w-full accent-[var(--color-accent)]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-[var(--color-text-muted)]">Gate B Score (Answer Faithfulness)</span>
                    <span className="text-[var(--color-pass)] font-bold">{gateB.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={gateB}
                    onChange={(e) => setGateB(parseFloat(e.target.value))}
                    className="w-full accent-[var(--color-accent)]"
                  />
                </div>
              </div>

              {/* Live Comparison Output */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-[var(--color-border)]">
                {/* Arithmetic Mean */}
                <div className="p-3.5 rounded-lg bg-[var(--color-surface-2)] space-y-1.5 border border-[var(--color-border)]">
                  <div className="flex justify-between font-mono">
                    <span className="text-[var(--color-text-muted)]">Weighted Arithmetic Mean</span>
                    <span className="font-bold text-[var(--color-warn)]">{arithmetic.toFixed(3)}</span>
                  </div>
                  <div className="h-2 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--color-warn)]"
                      style={{ width: `${Math.min(100, arithmetic * 100)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--color-text-muted)] font-sans">
                    False sense of security: passes 0.33 even when faithfulness is near zero.
                  </p>
                </div>

                {/* Harmonic Mean */}
                <div className="p-3.5 rounded-lg bg-[var(--color-surface-2)] space-y-1.5 border border-[var(--color-border)]">
                  <div className="flex justify-between font-mono">
                    <span className="text-[var(--color-text-muted)]">Weighted Harmonic Mean (Used by Pipeline)</span>
                    <span className={`font-bold ${harmonic >= threshold ? "text-[var(--color-pass)]" : "text-[var(--color-fail)]"}`}>
                      {harmonic.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[var(--color-surface-3)] rounded-full overflow-hidden">
                    <div
                      className={`h-full ${harmonic >= threshold ? "bg-[var(--color-pass)]" : "bg-[var(--color-fail)]"}`}
                      style={{ width: `${Math.min(100, harmonic * 100)}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--color-text-muted)] font-sans">
                    Collapses immediately when either gate approaches zero, enforcing both conditions.
                  </p>
                </div>
              </div>
            </div>

            {/* Verdict Decision Matrix Table */}
            <div className="space-y-3 pt-2">
              <h3 className="text-sm font-bold text-white">Verdict Decision Matrix</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs font-mono">
                  <thead>
                    <tr className="border-b border-[var(--color-border)] text-[var(--color-text-faint)]">
                      <th className="py-2.5">Verdict State</th>
                      <th className="py-2.5">Gate A (≥ 0.45)</th>
                      <th className="py-2.5">Gate B (≥ 0.25)</th>
                      <th className="py-2.5">Composite (≥ 0.33)</th>
                      <th className="py-2.5">User-Visible Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)] text-[var(--color-text)]">
                    <tr>
                      <td className="py-2 font-bold text-[var(--color-pass)]">Verified &amp; Answered</td>
                      <td className="py-2">Pass</td>
                      <td className="py-2">Pass</td>
                      <td className="py-2">≥ 0.33</td>
                      <td className="py-2 text-[var(--color-text-muted)] font-sans">Displays verified answer with inline [Ref] citations.</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-bold text-[var(--color-warn)]">Answered · Low Confidence Warning</td>
                      <td className="py-2">Pass</td>
                      <td className="py-2">Pass</td>
                      <td className="py-2">&lt; 0.33</td>
                      <td className="py-2 text-[var(--color-text-muted)] font-sans">Displays answer with amber warning banner.</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-bold text-[var(--color-fail)]">Abstained · Insufficient Context</td>
                      <td className="py-2">Fail</td>
                      <td className="py-2">Not Run (0 tokens)</td>
                      <td className="py-2">N/A</td>
                      <td className="py-2 text-[var(--color-text-muted)] font-sans">Refuses before generation; saves 3–6s of compute.</td>
                    </tr>
                    <tr>
                      <td className="py-2 font-bold text-[var(--color-fail)]">Abstained · Ungrounded Answer</td>
                      <td className="py-2">Pass</td>
                      <td className="py-2">Fail (or Veto 0.15)</td>
                      <td className="py-2">N/A</td>
                      <td className="py-2 text-[var(--color-text-muted)] font-sans">Suppresses answer; allows inspection in withheld drawer.</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Diagnostic Lab */}
        {activeTab === "lab" && (
          <div className="space-y-4 text-xs text-[var(--color-text)]">
            {[
              {
                title: "Experiment 1 · Precision vs. Coverage Trade-off",
                body: "Open 'Calibrated Gate Thresholds' in the sidebar and raise Gate B from 0.25 to 0.85. Run the Reasoning sample to observe selective prediction trading coverage for stricter verification.",
              },
              {
                title: "Experiment 2 · Isolating Gate B when Gate A is Disabled",
                body: "Lower Gate A threshold to 0.00 and run the Amazon rainfall out-of-scope query. Watch whether the generator self-refuses (INSUFFICIENT_CONTEXT) or Gate B catches the ungrounded response.",
              },
              {
                title: "Experiment 3 · Guarded vs. Prompt-Only vs. Baseline Control Arm (H3 Ablation)",
                body: "Select 'Prompt-Only (No Gates · H3 Ablation)' in the sidebar. The system prompt contains the abstention instruction and citations, but gates are unforced. Compare this against 'Baseline Control' and 'Guarded' to measure how much hallucination prevention comes from the prompt alone vs. the confidence gates.",
              },
              {
                title: "Experiment 4 · Gate B v1 (passage) vs. Gate B v2 (both / multi_hop)",
                body: "Open 'NLI Granularity & Hypotheses (M5)' in the sidebar. Compare 'passage' mode against 'both' (passages + 3-sentence windows) or 'multi_hop'. Windowing prevents DeBERTa-v3 from going neutral on long paragraphs and properly entails synthesized multi-hop facts.",
              },
            ].map((exp, idx) => (
              <div key={idx} className="ink-card p-4 bg-[var(--color-surface-1)] space-y-1.5">
                <span className="font-bold text-white text-xs block">{exp.title}</span>
                <p className="text-[var(--color-text-muted)] leading-relaxed">{exp.body}</p>
              </div>
            ))}
          </div>
        )}

        {/* Tab 4: Viva & M1–M5 Defense */}
        {activeTab === "viva" && (
          <div className="space-y-3 text-xs text-[var(--color-text)]">
            {[
              {
                q: "Q1: Why use two separate gates instead of one post-generation score?",
                a: "Faithfulness is undefined until an answer exists, whereas retrieval relevance depends only on the query and retrieved passages. Gate A skipped LLM generation on 48 of 150 SQuAD 2.0 items (~16 ms vs ~3,000 ms) and carries the strongest hallucination-ranking signal on SQuAD 2.0 (AUROC 0.63).",
              },
              {
                q: "Q2: Why did Milestone 3 have 72% over-abstention, and how did Milestone 5 fix it?",
                a: "Audit of M3 revealed that 35 of the 36 answerable answers suppressed by Gate B were actually correct. DeBERTa-v3-base (trained on 1–2 sentence premises) went neutral when handed whole 100–350 word paragraphs. Gate B v2 (premise='both') scores each claim against both full passages and overlapping 3-sentence windows, raising Gate B AUROC from 0.56 to 0.65 and cutting over-abstention from 71% to 48% (paired McNemar p < 0.001) while maintaining 97.4% selective accuracy (38/39).",
              },
              {
                q: "Q3: How much of unanswerable refusal comes from the prompt vs. the gates?",
                a: "On the 75 unanswerable SQuAD 2.0 items in M3, 67 were refused in total: 33 by Gate A, 7 by Gate B (40 from the gates), and 27 from the generator's own INSUFFICIENT_CONTEXT self-refusal.",
              },
              {
                q: "Q4: Why use local DeBERTa NLI instead of an LLM-as-a-Judge in production?",
                a: "In reports/judge_agreement.json, local NLI ran Gate B in 261.7 ms median vs 224,372.8 ms (~860× faster) for the DeepEval LLM judge, with near-zero Cohen's kappa (-0.037), showing small local LLM judges are neither fast enough for inline gating nor reliable ground-truth calibrators.",
              },
            ].map((qa, idx) => (
              <div key={idx} className="ink-card p-4 bg-[var(--color-surface-1)] space-y-2">
                <span className="font-bold text-white text-xs block">{qa.q}</span>
                <p className="text-[var(--color-text-muted)] leading-relaxed">{qa.a}</p>
              </div>
            ))}
          </div>
        )}

        {/* Tab 5: Custom Documents */}
        {activeTab === "corpus" && (
          <div className="space-y-4 text-xs text-[var(--color-text)]">
            <h2 className="text-sm font-bold text-white">Indexing Custom Documents</h2>
            <p className="text-[var(--color-text-muted)]">
              You can ingest custom .pdf, .docx, .md, or .txt documents in two ways:
            </p>
            <ol className="list-decimal list-inside space-y-2 text-[var(--color-text-muted)]">
              <li>
                <strong className="text-white">Directly in the Web Studio</strong>: Expand &apos;Corpus &amp; Document Upload&apos; in the sidebar, drop your files, and click &apos;Ingest &amp; Rebuild Index&apos;.
              </li>
              <li>
                <strong className="text-white">Via Command Line</strong>: Place your files into <code className="text-white font-mono">data/raw/</code> and run:
              </li>
            </ol>
            <pre className="p-3 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)] font-mono text-xs text-[var(--color-accent)]">
              python scripts/build_index.py --reset
            </pre>
          </div>
        )}

        {/* Tab 6: Troubleshooting */}
        {activeTab === "troubleshooting" && (
          <div className="space-y-3 text-xs text-[var(--color-text)]">
            {[
              {
                title: "Cold start takes 20–60 seconds on the first query",
                body: "Expected behavior: all-MiniLM-L6-v2, ms-marco-MiniLM-L-6-v2, and nli-deberta-v3-base load into memory on the very first query.",
              },
              {
                title: "ConnectionError / Ollama pipeline failure",
                body: "Start the Ollama daemon (ollama serve) and ensure ollama pull llama3.1:8b has completed, or switch the provider to Gemini/Groq in the sidebar.",
              },
              {
                title: "Empty index warning",
                body: "Click 'Ingest & Rebuild Index' in the sidebar or run 'python scripts/build_index.py --reset'.",
              },
            ].map((t, idx) => (
              <div key={idx} className="ink-card p-4 bg-[var(--color-surface-1)] space-y-1.5">
                <span className="font-bold text-white text-xs block">{t.title}</span>
                <p className="text-[var(--color-text-muted)] leading-relaxed">{t.body}</p>
              </div>
            ))}
          </div>
        )}

        {/* Tab 7: Technical Glossary */}
        {activeTab === "glossary" && (
          <div className="space-y-3 text-xs text-[var(--color-text)]">
            {[
              { term: "Gate A (Reranker)", desc: "Pre-generation cross-encoder (ms-marco-MiniLM-L-6-v2) scoring query-passage relevance." },
              { term: "Gate B v2 (NLI)", desc: "Post-generation DeBERTa-v3 cross-encoder testing claim entailment over passages + 3-sentence windows." },
              { term: "RAGTruth Taxonomy", desc: "Categorises claims into Supported, Baseless Information (absent), or Evident Conflict (contradicted)." },
              { term: "Weighted Harmonic Mean", desc: "Composite formula 1 / (0.4/A + 0.6/B) that collapses if either gate approaches zero." },
              { term: "Selective Accuracy", desc: "Proportion of answered questions that are correct (97.4% on SQuAD 2.0 answerable items under Gate B v2)." },
              { term: "AURC", desc: "Area Under the Risk–Coverage Curve (lower is better; 0.460 for Gate A vs 0.547 random ranking)." },
            ].map((g, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-[var(--color-surface-2)] border border-[var(--color-border)]">
                <strong className="text-white font-mono text-xs">{g.term}:</strong>{" "}
                <span className="text-[var(--color-text-muted)]">{g.desc}</span>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
