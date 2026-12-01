# Confidence-Aware RAG: Comprehensive Feature Audit & Parity Specification

> **Document Status**: Complete (Phase 0 Audit)  
> **Target Scope**: 100% functional parity translation from Streamlit (`app.py`, `pages/*`, `src/ui.py`) to Enterprise Web App (FastAPI backend + Next.js App Router frontend).  
> **Audited Modules**: `app.py`, `pages/1_How_to_use.py`, `pages/2_Monitoring_Dashboard.py`, `src/ui.py`, `src/pipeline.py`, `src/store.py`, `src/config.py`, `src/confidence.py`, `src/llm.py`, `src/ingest.py`, `src/retriever.py`, `src/scorers.py`.  
> **Preservation Rule**: Existing backend logic in `src/` and all 102 passing unit tests in `tests/` are completely preserved and untouched.

---

## 1. Executive Summary & Parity Contract

This document provides an exhaustive inventory of **every user-facing feature, interactive control, metric, status gauge, data visualization, telemetry signal, and state parameter** across the Confidence-Aware RAG application. 

Every single item documented in this audit is guaranteed full functional parity in the upcoming FastAPI service layer (`api/`) and Next.js frontend (`web/`). No feature will be dropped, simplified, or abstracted away. The existing Streamlit application is preserved as `app_legacy.py` until all acceptance criteria are verified.

---

## 2. Master Feature, Control, Metric & State Inventory

| ID | Domain | Feature / Control / Metric Name | Source File & Location | State Key / Config Parameter | Type & UI Component | Underlying Backend Hook / Logic |
|---|---|---|---|---|---|---|
| **NAV-01** | Navigation | Studio / Verification Rail View | `app.py:98`, `src/ui.py:870` | Route `/` | Top Nav / Sidebar Link | Loads main query verification desk and inspector |
| **NAV-02** | Navigation | Architecture & Viva Guide View | `app.py:99`, `pages/1_How_to_use.py:29` | Route `/how-to-use` | Top Nav / Sidebar Link | Educational walkthrough, viva defense, interactive harmonic mean simulator |
| **NAV-03** | Navigation | Telemetry & Audit Dashboard View | `app.py:100`, `pages/2_Monitoring_Dashboard.py:90` | Route `/dashboard` | Top Nav / Sidebar Link | SQLite query stream analytics, M1–M5 benchmarks, latency budget |
| **ARM-01** | Execution Arm | Guarded (2-Gate Safety) Mode | `app.py:106`, `src/pipeline.py:78` | `exec_mode="guarded"`, `baseline=False, prompt_only=False` | Radio / Segmented Control | Enforces Gate A relevance pre-generation and Gate B NLI post-generation |
| **ARM-02** | Execution Arm | Prompt-Only (H3 Ablation) Mode | `app.py:107`, `src/pipeline.py:103` | `exec_mode="prompt_only"`, `prompt_only=True, baseline=False` | Radio / Segmented Control | Measures gates but does not enforce them; generator self-abstains via prompt |
| **ARM-03** | Execution Arm | Baseline Control (Unguarded) Mode | `app.py:108`, `src/pipeline.py:87` | `exec_mode="baseline"`, `baseline=True, prompt_only=False` | Radio / Segmented Control | Disables both gates; standard conventional RAG baseline control |
| **ARM-04** | Execution Arm | Side-by-Side Arm Comparison Mode | `app.py:109`, `app.py:348` | `exec_mode="side_by_side"`, `compare_both=True` | Radio / Segmented Control | Runs Guarded and Baseline in parallel and displays two-column comparison |
| **MOD-01** | Model Backend | Generator LLM Provider Selector | `app.py:122`, `src/config.py:42` | `settings.llm.provider` | Dropdown Select (`ollama`, `groq`, `gemini`) | Sets LLM provider; hot-swaps without restarting application |
| **MOD-02** | Model Backend | Active Generator Model Name Display | `app.py:448`, `src/ui.py:880` | `settings.llm.generator_model` | Chip / Status Label | Displays active generator model (e.g., `llama3.1:8b`, `gemini-2.5-flash`) |
| **MOD-03** | Model Backend | Confidence Verifier Backend Selector | `app.py:129`, `src/config.py:120` | `settings.confidence.scorer` | Dropdown Select (`nli`, `llm`, `both`) | `nli` (local cross-encoders), `llm` (DeepEval judge), or `both` (agreement study) |
| **MOD-04** | Model Backend | Test LLM Connection Button | `app.py:137`, `src/llm.py:136` | N/A (action trigger) | Button with Feedback Banner | Executes `src.llm.health_check()`; returns roundtrip success or error message |
| **NLI-01** | NLI Config | NLI Premise Granularity Selector | `app.py:153`, `src/config.py:141` | `settings.confidence.nli_premise`, `cfg_nli_premise` | Dropdown (`both`, `multi_hop`, `window`, `passage`) | `both` (passages + 3-sent windows), `multi_hop` (top-2 pairs), `window`, `passage` (v1) |
| **NLI-02** | NLI Config | NLI Hypothesis Construction Selector | `app.py:164`, `src/config.py:132` | `settings.confidence.nli_hypothesis`, `cfg_nli_hypothesis` | Dropdown (`claim`, `claim_clean`, `qa_short`, `qa`) | `claim` (v1 raw sentence), `claim_clean` (strips `[1]`), `qa_short`, `qa` |
| **CAL-01** | Thresholds | Gate A Relevance Threshold Slider | `app.py:174`, `src/config.py:99` | `settings.confidence.gate_a_threshold`, `cfg_gate_a` | Continuous Slider (0.00–1.00, step 0.01, default 0.45) | Threshold for ms-marco reranker pre-generation sufficiency gate |
| **CAL-02** | Thresholds | Gate B Groundedness Threshold Slider | `app.py:181`, `src/config.py:103` | `settings.confidence.gate_b_threshold`, `cfg_gate_b` | Continuous Slider (0.00–1.00, step 0.01, default 0.25) | Threshold for DeBERTa NLI post-generation claim entailment gate |
| **CAL-03** | Thresholds | Composite Warning Threshold Slider | `app.py:188`, `src/config.py:109` | `settings.confidence.composite_threshold`, `cfg_composite` | Continuous Slider (0.00–1.00, step 0.01, default 0.33) | Threshold for weighted harmonic mean composite low-confidence flag |
| **CAL-04** | Thresholds | Top-K Passages Slider | `app.py:195`, `src/config.py:78` | `settings.retrieval.top_k`, `cfg_top_k` | Discrete Slider (1–12, step 1, default 5) | Number of chunks retrieved by bi-encoder from ChromaDB |
| **CAL-05** | Thresholds | Reset to Calibrated Defaults Button | `app.py:197`, `app.py:80` | `_reset_thresholds()` | Action Button | Restores Gate A (0.45), Gate B (0.25), Composite (0.33), Top-K (5), Premise (`both`) |
| **CORP-01**| Corpus | Live Indexed Passages Counter | `app.py:235`, `src/ui.py:882` | `_index_count()` | Status Chip with Indicator Dot | Queries Chroma collection count; renders green dot when indexed, warning if empty |
| **CORP-02**| Corpus | Multi-Format Document File Uploader | `app.py:204`, `src/ingest.py:26` | `uploaded_files` | File Drag & Drop (`.pdf`, `.docx`, `.md`, `.txt`) | Stages documents for ingestion into `data/raw/` |
| **CORP-03**| Corpus | Ingest & Rebuild Index Action Button | `app.py:209`, `src/ingest.py:60` | Action Trigger | Primary Action Button | Writes raw files, calls `build_index(RAW_DIR, reset=True)`, re-initializes vector store |
| **PREF-01**| Interface | Ambient Cursor Effects Toggle | `app.py:220`, `src/ui.py:1249` | `ambient_effects` (bool) | Toggle Switch | Enables/disables mouse tracking radial glow and subtle canvas particles |
| **SMPL-01**| Diagnostics | Sample 1: "Lists · Grounded Pass" | `app.py:40`, `src/ui.py:1215` | `sample_1` | Diagnostic Card + Action Button | "What are the five stages of a standard RAG pipeline?" (Passes Gate A 0.50 & Gate B 0.997) |
| **SMPL-02**| Diagnostics | Sample 2: "False Alarm · NLI Edge Case" | `app.py:47`, `src/ui.py:1215` | `sample_2` | Diagnostic Card + Action Button | "What is the difference between Baseless Information and Evident Conflict?" (Compares v1 vs v2) |
| **SMPL-03**| Diagnostics | Sample 3: "Reasoning · Multi-Claim" | `app.py:53`, `src/ui.py:1215` | `sample_3` | Diagnostic Card + Action Button | "Why can faithfulness only be computed after generation?" (Multi-claim verification test) |
| **SMPL-04**| Diagnostics | Sample 4: "Out of Scope · Gate A Refusal" | `app.py:59`, `src/ui.py:1215` | `sample_4` | Diagnostic Card + Action Button | "What is the average annual rainfall in the Amazon basin?" (Gate A refuses in ~15 ms, 0 tokens) |
| **QRY-01** | Query | Command Bar Query Input | `app.py:296`, `app.py:303` | `question`, `submitted` | Text Input + "Verify & Ask" Button | Accepts user question; keyboard shortcut `/` focuses input field |
| **STAT-01**| Real-Time Rail| Live 5-Stage Pipeline Animation | `src/ui.py:899`, `src/ui.py:1002` | `PipelineResult`, `status` | Stepper Rail with Live Latencies | Visualizes Retrieve → Gate A → Generate → Gate B → Decide with state & wall latency |
| **STAT-02**| Real-Time Rail| Stage 1: Vector Retrieval Node | `src/ui.py:922` | `result.retrieval_ms` | Node Chip (`PASSED`) | Number of chunks retrieved via MiniLM bi-encoder with retrieval latency |
| **STAT-03**| Real-Time Rail| Stage 2: Gate A Reranker Node | `src/ui.py:935` | `rep.gate_a.score`, `gate_a.passed` | Node Chip (`PASSED` / `FAILED`) | ms-marco-MiniLM relevance score vs threshold (0.45) with latency |
| **STAT-04**| Real-Time Rail| Stage 3: LLM Generation Node | `src/ui.py:952` | `result.generation.latency_ms` | Node Chip (`GENERATED` / `SKIPPED`) | Generator model invocation latency; shows `SKIPPED` if Gate A failed |
| **STAT-05**| Real-Time Rail| Stage 4: Gate B NLI Verification Node| `src/ui.py:968` | `rep.gate_b.score`, `gate_b.passed` | Node Chip (`PASSED` / `FAILED` / `SKIPPED`)| DeBERTa-v3 claim entailment score vs threshold (0.25) with latency |
| **STAT-06**| Real-Time Rail| Stage 5: Decision & Verdict Node | `src/ui.py:985` | `rep.composite`, `rep.verdict` | Node Chip (`ANSWER` / `ABSTAIN` / `FLAGGED`)| Harmonic composite score and final pipeline disposition with decision latency |
| **VRD-01** | Verdict | Verified & Answered Verdict Banner | `src/ui.py:60`, `src/ui.py:1009` | `verdict="answer"` | Emerald Banner (`#34D399`) | Indicates both Gate A and Gate B passed; composite confidence is high |
| **VRD-02** | Verdict | Answered · Low Confidence Warning | `src/ui.py:67`, `src/ui.py:1009` | `verdict="flag_low_confidence"` | Amber Banner (`#FBBF24`) | Both gates cleared individually, but weighted harmonic composite < 0.33 |
| **VRD-03** | Verdict | Abstained · Insufficient Context (Gate A)| `src/ui.py:74`, `src/ui.py:1009`| `verdict="abstain_no_context"` | Rose Banner (`#F87171`) | Gate A relevance < 0.45; generation aborted, saving 100% LLM token budget |
| **VRD-04** | Verdict | Abstained · Ungrounded Answer (Gate B) | `src/ui.py:81`, `src/ui.py:1009` | `verdict="abstain_ungrounded"` | Rose Banner (`#F87171`) | Gate B support < 0.25 or contradiction veto cap triggered (0.15) |
| **KPI-01** | Metrics | Gate A Relevance KPI Card | `app.py:405`, `src/ui.py:1204` | `rep.gate_a.score` | KPI Card with Status Color | Displays Gate A score to 3 decimal places vs threshold 0.45 |
| **KPI-02** | Metrics | Gate B Support KPI Card | `app.py:412`, `src/ui.py:1204` | `rep.gate_b.score` | KPI Card with Status Color | Displays Gate B score to 3 decimal places vs threshold 0.25 (or "Skipped") |
| **KPI-03** | Metrics | Harmonic Composite KPI Card | `app.py:420`, `src/ui.py:1204` | `rep.composite` | KPI Card with Status Color | Displays $1 / (0.4/A + 0.6/B)$ composite confidence score |
| **KPI-04** | Metrics | Total & Gates Latency KPI Card | `app.py:433`, `src/ui.py:1204` | `result.total_ms`, `gate_latencies` | KPI Card with Sub-Metric | Total wall latency in seconds and combined verification gates time in ms |
| **ANS-01** | Response | Verified System Answer Display | `app.py:444`, `src/ui.py:1036` | `result.displayed_answer` | Elevated Card with Typographic Styles | Displays generator response with model badge; suppresses if abstained |
| **ANS-02** | Response | Interactive Inline Citation Badges | `src/ui.py:90`, `src/ui.py:1036` | RegEx `\[(\d+)\]` | Interactive Inline Badges (`Ref 1`) | Converts bracketed citations into interactive reference tags |
| **ANS-03** | Response | Inspect Withheld LLM Draft Drawer | `app.py:456` | `result.answer` (when abstained) | Collapsible Drawer / Expander | Allows inspection of the draft suppressed by Gate B for transparency |
| **INSP-01**| Inspector | Sticky Verification Inspector Rail | `app.py:472`, `src/ui.py:1119` | `rep`, `settings.confidence` | Gauge Rail & Waterfall | Real-time gauge bars and latency waterfall on right column (38% split) |
| **COMP-01**| Comparison | Side-by-Side Dual-Arm Display | `app.py:485` | `guarded_res`, `base_res` | Two-Column Split View | Side-by-side comparison of Guarded vs Baseline answers, scores, and verdicts |
| **TAB-01** | Tabbed Views | Confidence Gauges & Signals Tab | `app.py:737`, `app.py:510` | Tab Selection | Tabbed Content Panel | Score bars for Gate A, Gate B, Composite, plus raw embedding diagnostics |
| **TAB-02** | Tabbed Views | Claim-Level NLI Verification Tab | `app.py:738`, `app.py:559` | Tab Selection | Tabbed Content Panel | Sentence-level breakdown under RAGTruth taxonomy with 3-segment bars |
| **TAB-03** | Tabbed Views | Retrieved Passages & Spans Tab | `app.py:739`, `app.py:606` | Tab Selection | Tabbed Content Panel | Chunk cards, cosine similarities, reranker scores, and green span highlights |
| **TAB-04** | Tabbed Views | Telemetry & Latency Budget Tab | `app.py:740`, `app.py:631` | Tab Selection | Tabbed Content Panel | Per-stage latency breakdown table, percentage share, configuration audit |
| **BAR-01** | Visualizations| Gate A Sufficiency Score Bar | `app.py:512`, `src/ui.py:1073` | `a.score`, `gate_a_threshold` | Linear Gauge Bar with Threshold Marker | Colored progress gauge showing Gate A score and operating threshold marker |
| **BAR-02** | Visualizations| Gate B Groundedness Score Bar | `app.py:518`, `src/ui.py:1073` | `b.score`, `gate_b_threshold` | Linear Gauge Bar with Threshold Marker | Colored progress gauge showing Gate B score and operating threshold marker |
| **BAR-03** | Visualizations| Composite Confidence Score Bar | `app.py:526`, `src/ui.py:1073` | `rep.composite`, `composite_threshold`| Linear Gauge Bar with Threshold Marker | Weighted harmonic mean gauge showing composite score and warning marker |
| **DIAG-01**| Diagnostics | Raw Diagnostic Signals Data Table | `app.py:533` | `GateAResult` fields | Data Table | Cross-encoder relevance, top-1 cosine, mean top-k cosine, similarity margin |
| **CLM-01** | Claims | Supported Claims Count KPI Card | `app.py:567`, `GateBResult.taxonomy` | `counts["supported"]` | KPI Card (`#34D399`) | Count of answer claims with NLI entailment probability $\ge 0.50$ |
| **CLM-02** | Claims | Baseless Information Count KPI Card | `app.py:569`, `GateBResult.taxonomy` | `counts["baseless_information"]` | KPI Card (`#FBBF24`) | Count of answer claims absent from context (neutral $\ge 0.50$) |
| **CLM-03** | Claims | Evident Conflict Count KPI Card | `app.py:571`, `GateBResult.taxonomy` | `counts["evident_conflict"]` | KPI Card (`#F87171`) | Count of answer claims contradicting source (contra $\ge 0.50$, margin $\ge 0.30$) |
| **CLM-04** | Claims | Per-Claim Verification Card | `app.py:579` | `ClaimScore` list | Card with Stacked Bar & Scores | Claim text, RAGTruth badge, best-match passage index, and E/N/C stats |
| **CLM-05** | Claims | Claim 3-Segment Distribution Bar | `app.py:592` | `c.entailment`, `neutral`, `contradiction` | Stacked Segment Bar | Entailment (green), Neutral (slate), Contradiction (red) proportional widths |
| **SRC-01** | Passages | Retrieved Chunk Accordions | `app.py:616` | `result.retrieval.chunks` | Expandable Cards | Passage title, source document name, bi-encoder cosine similarity |
| **SRC-02** | Passages | Cross-Encoder Reranker Chunk Score | `app.py:620` | `a.per_chunk_relevance[i]` | Chip Badge | ms-marco reranker score for each individual passage chunk |
| **SRC-03** | Passages | Verified Claim Span Highlighting | `app.py:627`, `src/ui.py:1048` | `supported_claims` | Highlighted Prose Spans | Passages rendered with sentences supporting verified claims highlighted |
| **TEL-01** | Telemetry | Pipeline Stage Latency Budget Table | `app.py:643` | `PipelineResult` timings | Data Table | Stage name, latency in ms, and percentage of total query latency |
| **TEL-02** | Telemetry | DeepEval LLM Judge Reasoning Drawer | `app.py:659` | `a.llm_reason`, `b.llm_reason` | Text Block / Accordion | Explanations emitted by LLM judge for relevancy and faithfulness |
| **DOC-01** | Viva Guide | Interactive Harmonic Mean Simulator | `pages/1_How_to_use.py:126`| `ra`, `rb`, `cfg.weights` | Dual Sliders + Comparison Bars | Compares weighted arithmetic mean vs weighted harmonic mean live |
| **DOC-02** | Viva Guide | Verdict Decision Matrix Table | `pages/1_How_to_use.py:98` | Matrix Definition | Reference Table | Full 4-state matrix mapping Gate A, Gate B, Composite to pipeline action |
| **DOC-03** | Viva Guide | 4 Guided Diagnostic Experiments | `pages/1_How_to_use.py:148`| Experiment Guides | 4 Structured Containers | Detailed protocols for testing precision/coverage, Gate B isolation, etc. |
| **DOC-04** | Viva Guide | Milestone 1–5 Viva Defense Q&A | `pages/1_How_to_use.py:179`| Q&A Catalog | 4 Expandable Accordions | Explanations for two-gate design, M3 over-abstention fix, prompt vs gates |
| **DOC-05** | Viva Guide | Custom Document Indexing Guide | `pages/1_How_to_use.py:212`| Documentation | Code Block & Instructions | Guide for CLI and UI ingestion of custom domain documents |
| **DOC-06** | Viva Guide | Troubleshooting Guide | `pages/1_How_to_use.py:222`| Issue Catalog | 3 Expandable Accordions | Solutions for cold start, Ollama daemon disconnects, and empty index |
| **DOC-07** | Viva Guide | Technical Glossary | `pages/1_How_to_use.py:242`| Term Definitions | Definition List | Formal definitions for Gate A, Gate B, RAGTruth, Harmonic Mean, etc. |
| **DASH-01**| Dashboard | Telemetry Stream Selector | `pages/2_Monitoring_Dashboard.py:93` | `scope` | Dropdown Select | Selects Interactive Studio, HotpotQA Sweep, or benchmark `run_tag` |
| **DASH-02**| Dashboard | Max Records to Inspect Slider | `pages/2_Monitoring_Dashboard.py:99` | `limit` (int) | Discrete Slider (20–3000, default 500) | Limits number of historical query records loaded from SQLite |
| **DASH-03**| Dashboard | Total Logged Queries KPI Card | `pages/2_Monitoring_Dashboard.py:126`| `len(df)` | KPI Card | Total queries evaluated in selected telemetry stream |
| **DASH-04**| Dashboard | Verified & Answered KPI Card | `pages/2_Monitoring_Dashboard.py:130`| `ans_cnt`, `flagged.sum()` | KPI Card (`#34D399`) | Total answered queries, percentage of stream, low-confidence count |
| **DASH-05**| Dashboard | Protected (Abstained) KPI Card | `pages/2_Monitoring_Dashboard.py:139`| `abs_cnt`, `abs_pct` | KPI Card (`#F87171`) | Total refused queries and abstention percentage |
| **DASH-06**| Dashboard | Median Latency & Mean Composite KPI | `pages/2_Monitoring_Dashboard.py:148`| `med_s`, `comp_mean` | KPI Card (`#FBBF24`) | Median query turnaround in seconds and mean harmonic composite |
| **DASH-07**| Dashboard | Verdict Distribution Bar Chart | `pages/2_Monitoring_Dashboard.py:174`| `df["verdict"]` counts | Categorical Horizontal Bar Chart | Distribution across the 4 verdict states in semantic colors |
| **DASH-08**| Dashboard | Gate & Composite Trajectory Line Chart | `pages/2_Monitoring_Dashboard.py:211`| `gate_a_score`, `gate_b_score`, `composite` | Multi-Series Time-Series Line Chart | Sequential query progression of Gate A, Gate B, and Composite |
| **DASH-09**| Dashboard | SQuAD 2.0 Single-Hop Benchmark Table| `pages/2_Monitoring_Dashboard.py:260`| `reports/audit_m5.json` | Audited Benchmark Table | 5 configurations (Baseline, Guarded M2, M3, M5 Window, M5 Final) |
| **DASH-10**| Dashboard | HotpotQA Multi-Hop Benchmark Table | `pages/2_Monitoring_Dashboard.py:310`| `reports/audit_m5.json` | Audited Benchmark Table | Sentence vs 800-Char chunking across Baseline vs Guarded |
| **DASH-11**| Dashboard | RAGTruth Cumulative Claims KPI Cards| `pages/2_Monitoring_Dashboard.py:358`| `supported`, `baseless`, `conflicts` | 3 KPI Cards | Aggregate Supported, Baseless, Evident Conflict claim counts |
| **DASH-12**| Dashboard | RAGTruth Claims Distribution Chart | `pages/2_Monitoring_Dashboard.py:373`| Aggregate claim counts | Categorical Bar Chart | Visual distribution of evaluated claim taxonomy across dataset |
| **DASH-13**| Dashboard | Multi-Arm Comparison Table & Chart | `pages/2_Monitoring_Dashboard.py:387`| Grouped by `arm` | Summary Table + Grouped Bar Chart | Queries, answered, abstained, mean composite, median latency by arm |
| **DASH-14**| Dashboard | Median Latency Breakdown Bar Chart | `pages/2_Monitoring_Dashboard.py:422`| Median `retrieval`, `gate_a`, `gen`, `gate_b` | Horizontal Stage Bar Chart | Median latency contribution for each pipeline stage |
| **DASH-15**| Dashboard | Interactive Raw Telemetry Log Table | `pages/2_Monitoring_Dashboard.py:452`| All query columns | Paginated / Filterable Table | Detailed table of every historical execution |
| **DASH-16**| Dashboard | Export Telemetry Selection as CSV | `pages/2_Monitoring_Dashboard.py:477`| `df.to_csv()` | File Download Button | Generates and exports `confidence_rag_telemetry.csv` |
| **DASH-17**| Dashboard | Danger Zone: Clear Telemetry Database| `pages/2_Monitoring_Dashboard.py:484`| `src.store.clear()` | Checkbox Confirmation + Button | Purges `data/runs.sqlite3` records |

---

## 3. Parity Checklist Cross-Reference

Every requirement specified in the Parity Checklist is mapped directly to its architectural implementation below:

- [x] **Execution Arms**:
  - `Guarded (2-Gate)`: `ARM-01`
  - `Prompt-Only (H3 ablation)`: `ARM-02`
  - `Baseline (Unguarded)`: `ARM-03`
  - `Side-by-Side (Guarded vs Baseline)`: `ARM-04`, `COMP-01`
- [x] **Model & Gate Backends**:
  - Generator provider (`ollama`, `groq`, `gemini`): `MOD-01`, `MOD-02`
  - Confidence verifier backend (`nli`, `llm`, `both`): `MOD-03`
  - "Test LLM Connection" button using `src.llm.health_check()`: `MOD-04`
  - NLI Granularity & Hypotheses (`both`, `multi_hop`, `window`, `passage`; `claim`, `claim_clean`, `qa_short`, `qa`): `NLI-01`, `NLI-02`
  - Calibrated gate thresholds panel (Gate A 0.45, Gate B 0.25, warning composite 0.33, top_k 1–12) with reset button: `CAL-01`, `CAL-02`, `CAL-03`, `CAL-04`, `CAL-05`
- [x] **Corpus Management**:
  - File upload (`.pdf`, `.docx`, `.md`, `.txt`) with live re-index: `CORP-02`, `CORP-03`
  - Live document/passage count display: `CORP-01`
- [x] **Query Experience**:
  - 4 Diagnostic Sample Queries with tags, questions, and rationales: `SMPL-01`, `SMPL-02`, `SMPL-03`, `SMPL-04`
  - Free-text query input with `/` shortcut: `QRY-01`
  - 5-stage pipeline timeline showing state (passed / failed / skipped / flagged) and live wall latency: `STAT-01`, `STAT-02`, `STAT-03`, `STAT-04`, `STAT-05`, `STAT-06`
  - Verdict banner with 4 core verdicts: `VRD-01`, `VRD-02`, `VRD-03`, `VRD-04`
  - Suppressed answer drawer ("Inspect Withheld LLM Draft"): `ANS-03`
  - KPI cards (Gate A Relevance, Gate B Support, Harmonic Composite, Latency): `KPI-01`, `KPI-02`, `KPI-03`, `KPI-04`
  - Side-by-side arm comparison view: `COMP-01`
  - Four result tabs:
    - Tab 1: Confidence Gauges & Signals (gauges, raw diagnostic table): `TAB-01`, `BAR-01`, `BAR-02`, `BAR-03`, `DIAG-01`
    - Tab 2: Claim-Level NLI Verification (KPI cards, RAGTruth cards, 3-segment bars, E/N/C numbers): `TAB-02`, `CLM-01`, `CLM-02`, `CLM-03`, `CLM-04`, `CLM-05`
    - Tab 3: Retrieved Passages & Spans (cards, cosine, reranker, span highlights): `TAB-03`, `SRC-01`, `SRC-02`, `SRC-03`
    - Tab 4: Telemetry & Latency Budget (stage latencies, shares, configs, judge reasoning): `TAB-04`, `TEL-01`, `TEL-02`
- [x] **Architecture & Viva Guide (Page 1)**:
  - Quick start with "Why Two Gates": `DOC-01`, `DOC-02`
  - Telemetry badge guide & decision matrix: `DOC-02`
  - Interactive weighted harmonic mean simulator: `DOC-01`
  - 4 guided diagnostic experiments: `DOC-03`
  - Milestone 1–5 audit Q&A for viva defense: `DOC-04`
  - Custom document indexing guide: `DOC-05`
  - Troubleshooting accordion: `DOC-06`
  - Technical glossary: `DOC-07`
- [x] **Telemetry & Audit Dashboard (Page 2)**:
  - Telemetry stream selector: `DASH-01`, `DASH-02`
  - Top KPI cards (Logged, Answered, Abstained, Latency/Composite): `DASH-03`, `DASH-04`, `DASH-05`, `DASH-06`
  - Tab 1: Live Overview (Verdict bar chart, Trajectory line chart): `DASH-07`, `DASH-08`
  - Tab 2: M1–M5 Benchmark Audit (SQuAD 2.0 & HotpotQA tables): `DASH-09`, `DASH-10`
  - Tab 3: RAGTruth Claims (Aggregate KPIs and chart): `DASH-11`, `DASH-12`
  - Tab 4: Arm Comparison (Table & grouped bar chart): `DASH-13`
  - Tab 5: Latency Budget (Median wall time breakdown): `DASH-14`
  - Tab 6: Raw Query Log (Interactive table with CSV export): `DASH-15`, `DASH-16`
  - Danger zone clear button: `DASH-17`

---

## 4. Phase 1 FastAPI Endpoint Specifications

To power the Next.js frontend with real-time SSE streaming and full parity, the following endpoints will be implemented in `api/`:

1. `POST /api/query`: Run pipeline execution with options (`arm`, `provider`, `scorer`, `premise_mode`, `hypothesis_mode`, `thresholds`). Returns full `PipelineResult` payload.
2. `GET /api/query/stream`: Server-Sent Events (SSE) streaming endpoint. Dispatches live stage events (`retrieve_start`, `retrieve_done`, `gate_a_start`, `gate_a_done`, `generate_start`, `generate_done`, `gate_b_start`, `gate_b_done`, `decide_done`) with real elapsed millisecond latencies so the UI verification rail animates live.
3. `GET /api/health`: Health check endpoint testing server availability and LLM provider connection via `src.llm.health_check()`.
4. `GET /api/corpus`: Returns indexed collection metadata, document count, and raw document list from ChromaDB and `data/raw/`.
5. `POST /api/corpus/upload`: Ingests multipart files (`.pdf`, `.docx`, `.md`, `.txt`) into `data/raw/` and rebuilds index via `src.ingest.build_index(reset=True)`.
6. `POST /api/corpus/reset`: Clears ChromaDB vector store collection and re-indexes sample documents.
7. `GET /api/config`: Returns active and calibrated threshold values (`gate_a`, `gate_b`, `composite`, `weights`, `top_k`, `nli_premise`, `nli_hypothesis`).
8. `POST /api/config`: Updates runtime threshold parameters in `settings`.
9. `GET /api/runs`: Loads telemetry records from `data/runs.sqlite3` with optional filtering by `run_tag`, `arm`, and `limit`.
10. `DELETE /api/runs`: Purges telemetry records via `src.store.clear()`.
11. `GET /api/benchmarks/audit`: Serves static audited benchmark reports from `reports/audit_m5.json` and `reports/calibration.json`.

---

## 5. Phase 0 Acceptance & Approval Gate

- [x] Streamlit legacy app copied and preserved as `app_legacy.py`.
- [x] Full feature and control inventory completed.
- [x] Parity checklist 100% verified against codebase.
- [x] All 102 unit tests in `tests/` confirmed green.
- [x] `FEATURES.md` generated and ready for review.

**Awaiting user approval of `FEATURES.md` before initiating Phase 1 (FastAPI Service Layer).**
