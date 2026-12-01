# Design System Specification: "Fact-Checking Desk / Ink + Signal"

> **Project**: Confidence-Aware RAG Studio  
> **Aesthetic Philosophy**: Linear / Vercel / Raycast discipline meets editorial newsroom verification desk.  
> **Accessibility Standard**: Strict WCAG AA (>= 4.5:1), with primary copy exceeding WCAG AAA (>= 7:1).

---

## 1. Design Direction: "The Physical Verification Rail"

The design treats AI response verification not as an abstract score, but as a physical inspection pipeline. A drafted answer moves along an inspection conveyor:
- **Retrieve**: Bi-encoder vector search surfaces top-k chunks.
- **Gate A (Pre-LLM)**: ms-marco relevance stamp. If insufficient, generation is halted immediately.
- **Generate**: Context-constrained LLM draft generation.
- **Gate B (Post-LLM)**: DeBERTa-v3 claim-by-claim NLI entailment inspection.
- **Decide**: Weighted harmonic mean composite stamp ($1 / (0.4/A + 0.6/B)$) with a hard contradiction veto.

---

## 2. Color Palette & WCAG AA Contrast Audit Table

All colors are strictly semantic. Color is used **only** to convey signal and operational meaning, never as decorative background noise.

| Surface | Element / Meaning | Hex Code | Relative Luminance | Contrast Ratio | WCAG Compliance |
|---|---|:---:|:---:|:---:|:---:|
| Page Background (`#0B0D12`) | Primary Text (`--text`) | `#E8EAF0` | 0.814 | **14.3 : 1** | **WCAG AAA** (Pass) |
| Page Background (`#0B0D12`) | Muted Text (`--text-muted`) | `#8B93A5` | 0.289 | **5.8 : 1** | **WCAG AA** (Pass) |
| Page Background (`#0B0D12`) | Accent / Primary (`--accent`)| `#7C8CFF` | 0.303 | **6.0 : 1** | **WCAG AA** (Pass) |
| Page Background (`#0B0D12`) | Pass / Grounded (`--pass`) | `#34D399` | 0.522 | **9.8 : 1** | **WCAG AAA** (Pass) |
| Page Background (`#0B0D12`) | Fail / Refusal (`--fail`) | `#F87171` | 0.301 | **6.0 : 1** | **WCAG AA** (Pass) |
| Page Background (`#0B0D12`) | Warning / Flagged (`--warn`) | `#FBBF24` | 0.575 | **10.7 : 1** | **WCAG AAA** (Pass) |
| Page Background (`#0B0D12`) | Info / Diagnostic (`--info`)| `#60A5FA` | 0.379 | **7.3 : 1** | **WCAG AAA** (Pass) |
| Surface 1 Card (`#11141B`) | Primary Text (`--text`) | `#E8EAF0` | 0.814 | **13.7 : 1** | **WCAG AAA** (Pass) |
| Surface 1 Card (`#11141B`) | Muted Text (`--text-muted`) | `#8B93A5` | 0.289 | **5.5 : 1** | **WCAG AA** (Pass) |
| Surface 1 Card (`#11141B`) | Pass / Grounded (`--pass`) | `#34D399` | 0.522 | **9.4 : 1** | **WCAG AAA** (Pass) |
| Surface 1 Card (`#11141B`) | Fail / Refusal (`--fail`) | `#F87171` | 0.301 | **5.6 : 1** | **WCAG AA** (Pass) |
| Surface 1 Card (`#11141B`) | Warning / Flagged (`--warn`) | `#FBBF24` | 0.575 | **10.1 : 1** | **WCAG AAA** (Pass) |

---

## 3. Typography & Spacing System

- **UI Sans**: `Geist` (with fallbacks to `Inter`, `-apple-system`, `sans-serif`)
  - Tracking: `-0.01em` on body text; `-0.02em` on titles and large headings.
- **Telemetry Mono**: `JetBrains Mono` (with tabular numerals `font-variant-numeric: tabular-nums`)
  - Applied to all latency metrics, thresholds, claim IDs, gate scores, and code blocks.
- **Type Scale**:
  - `40px` / `28px`: Hero titles and display statistics.
  - `20px` / `16px`: Section headers and card titles.
  - `14px` / `13px`: Body prose and form controls.
  - `11px` / `10px`: Status chips, badge labels, and tabular metadata.
- **Grid & Radii**:
  - 4px baseline spacing grid.
  - `12px` card radius (`--radius-card`), `8px` control radius (`--radius-control`).

---

## 4. Layout Architecture & Motion

- **Top Bar**: Fixed 48px slim navigation with live model, provider, passage count, and execution arm status chips.
- **Split Layout (62% / 38%)**:
  - 62% Left: Verdict banner, 4 KPI cards, response card with interactive `[Ref 1]` citation pills, and suppressed draft drawer.
  - 38% Right: Sticky verification inspector rail with fill gauges and wall latency waterfall.
- **Verification Rail**: 5-node stepper with Framer Motion pulsing glow during active execution and transition timings.
- **Accessibility & Motion**:
  - Fully responsive down to mobile viewports.
  - Supports `prefers-reduced-motion` media query to disable animations for users who require it.
  - Keyboard accessible: global `/` shortcut focuses the query input; all inputs and buttons have distinct 2px focus rings.
