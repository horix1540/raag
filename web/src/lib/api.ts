/* API client for Confidence-Aware RAG backend */

import type {
  CorpusFilePreview,
  CorpusStatus,
  HealthStatus,
  PipelineResult,
  QueryRequest,
  RunsData,
  SideBySideResult,
  SystemConfig,
} from "@/types/api";

function getApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  if (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1")
  ) {
    return "http://127.0.0.1:8000/api";
  }
  return "/api";
}

async function extractErrorMessage(res: Response): Promise<string> {
  const text = await res.text().catch(() => "");
  if (!text) return `HTTP ${res.status}`;
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed.detail === "string") {
      return parsed.detail;
    }
  } catch {
    // Plain text error body
  }
  return text;
}

async function fetchJSON<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${getApiBase()}${url}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const detail = await extractErrorMessage(res);
    throw new Error(`API ${res.status}: ${detail}`);
  }
  return res.json();
}

// --- Query ---
export async function runQuery(
  req: QueryRequest
): Promise<PipelineResult | SideBySideResult> {
  return fetchJSON("/query", {
    method: "POST",
    body: JSON.stringify(req),
  });
}

export function streamQuery(
  req: QueryRequest,
  onEvent: (eventType: string, data: Record<string, unknown>) => void,
  onDone: (result: PipelineResult) => void,
  onError: (err: Error) => void
): () => void {
  const params = new URLSearchParams();
  params.set("question", req.question);
  params.set("arm", req.arm);
  if (req.provider) params.set("provider", req.provider);
  if (req.scorer) params.set("scorer", req.scorer);
  if (req.nli_premise) params.set("nli_premise", req.nli_premise);
  if (req.nli_hypothesis) params.set("nli_hypothesis", req.nli_hypothesis);
  if (req.gate_a_threshold != null) params.set("gate_a_threshold", String(req.gate_a_threshold));
  if (req.gate_b_threshold != null) params.set("gate_b_threshold", String(req.gate_b_threshold));
  if (req.composite_threshold != null) params.set("composite_threshold", String(req.composite_threshold));
  if (req.top_k != null) params.set("top_k", String(req.top_k));
  if (req.collection) params.set("collection", req.collection);
  params.set("persist", String(req.persist ?? true));
  if (req.run_tag) params.set("run_tag", req.run_tag);

  const evtSource = new EventSource(`${getApiBase()}/query/stream?${params}`);
  let closed = false;

  const handler = (e: MessageEvent) => {
    try {
      const data = JSON.parse(e.data);
      if (e.type === "pipeline_finished" && data.result) {
        onDone(data.result as PipelineResult);
        evtSource.close();
        closed = true;
      } else {
        onEvent(e.type, data);
      }
    } catch (err) {
      onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  for (const t of ["stage_start", "stage_done", "stage_skipped", "pipeline_finished", "error"]) {
    evtSource.addEventListener(t, handler);
  }
  evtSource.onerror = () => {
    if (!closed) {
      onError(new Error("SSE connection lost"));
      evtSource.close();
    }
  };

  return () => {
    evtSource.close();
    closed = true;
  };
}

// --- Health ---
export function checkHealth(probeLlm = true): Promise<HealthStatus> {
  return fetchJSON(`/health?probe_llm=${probeLlm ? "true" : "false"}`);
}

// --- Corpus ---
export function getCorpus(): Promise<CorpusStatus> {
  return fetchJSON("/corpus");
}

export async function uploadDocuments(files: FileList | File[]): Promise<CorpusStatus> {
  const formData = new FormData();
  for (const f of Array.from(files)) formData.append("files", f);
  const res = await fetch(`${getApiBase()}/corpus/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) {
    throw new Error(await extractErrorMessage(res));
  }
  return res.json();
}

export function resetCorpus(): Promise<CorpusStatus> {
  return fetchJSON("/corpus/reset", { method: "POST" });
}

export function getCorpusFilePreview(filename: string): Promise<CorpusFilePreview> {
  return fetchJSON(`/corpus/files/${encodeURIComponent(filename)}`);
}

export function getCorpusFileRawUrl(filename: string): string {
  return `${getApiBase()}/corpus/files/${encodeURIComponent(filename)}/raw`;
}

export async function deleteCorpusFile(filename: string): Promise<CorpusStatus> {
  const res = await fetch(`${getApiBase()}/corpus/files/${encodeURIComponent(filename)}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(await extractErrorMessage(res));
  }
  return res.json();
}

// --- Config ---
export function getConfig(): Promise<SystemConfig> {
  return fetchJSON("/config");
}

export function updateConfig(updates: Record<string, unknown>): Promise<SystemConfig> {
  return fetchJSON("/config", {
    method: "POST",
    body: JSON.stringify(updates),
  });
}

// --- Telemetry Runs ---
export function getRuns(scope?: string, limit?: number): Promise<RunsData> {
  const params = new URLSearchParams();
  if (scope) params.set("scope", scope);
  if (limit) params.set("limit", String(limit));
  return fetchJSON(`/runs?${params}`);
}

export function clearRuns(): Promise<{ status: string; message: string }> {
  return fetchJSON("/runs", { method: "DELETE" });
}

// --- Benchmarks ---
export function getBenchmarks(): Promise<Record<string, unknown>> {
  return fetchJSON("/benchmarks/audit");
}
