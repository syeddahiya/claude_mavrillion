import type {
  AnswerResponse,
  ApiError,
  BeginResponse,
  FinishResponse,
  ResultsResponse,
} from "@/lib/game/types";

export type ApiResult<T> =
  | { kind: "ok"; data: T; sentPerf: number; recvPerf: number }
  | { kind: "error"; error: ApiError }
  /** Network failure, timeout or unreadable response: NOT an incorrect answer. */
  | { kind: "network" };

const TIMEOUT_MS = 8_000;

async function post<T>(path: string, body: unknown): Promise<ApiResult<T>> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const sentPerf = performance.now();
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      signal: ctl.signal,
    });
    const recvPerf = performance.now();
    if (res.status >= 500) return { kind: "network" };
    const json = await res.json();
    if (!res.ok) return { kind: "error", error: json as ApiError };
    return { kind: "ok", data: json as T, sentPerf, recvPerf };
  } catch {
    return { kind: "network" };
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  start: () => post<BeginResponse>("/api/run/start", {}),
  next: (token: string) => post<BeginResponse>("/api/run/next", { token }),
  answer: (token: string, answer: string) => post<AnswerResponse>("/api/run/answer", { token, answer }),
  finish: (token: string, reason: "skip" | "timeout") =>
    post<FinishResponse>("/api/run/finish", { token, reason }),
  results: (token: string) => post<ResultsResponse>("/api/run/results", { token }),
};
