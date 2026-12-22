import type {
  AnswerResponse,
  ApiError,
  FinishResponse,
  ResultsResponse,
  RunView,
  TodayResponse,
} from "@/lib/game/types";

export type ApiResult<T> =
  | { kind: "ok"; data: T; sentPerf: number; recvPerf: number }
  | { kind: "error"; error: ApiError }
  /** Network failure, timeout or unreadable response: NOT an incorrect answer. */
  | { kind: "network" };

const TIMEOUT_MS = 8_000;

const DEV_KEY_STORE = "mav.devkey";

/**
 * Developer key for seeing the answer banks on the results screen. Set it once by
 * opening the page with ?devkey=<key> (an empty value clears it); it is kept in this
 * browser's localStorage and stripped from the address bar. The server decides
 * whether the key is valid; players never have one.
 */
export function captureDevKey() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("devkey")) return;
    const k = url.searchParams.get("devkey") ?? "";
    if (k) localStorage.setItem(DEV_KEY_STORE, k);
    else localStorage.removeItem(DEV_KEY_STORE);
    url.searchParams.delete("devkey");
    window.history.replaceState(null, "", url.toString());
  } catch {
    /* storage unavailable */
  }
}

function devKey(): string | null {
  try {
    return localStorage.getItem(DEV_KEY_STORE);
  } catch {
    return null;
  }
}

async function post<T>(path: string, body: unknown, extraHeaders: Record<string, string> = {}): Promise<ApiResult<T>> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  const sentPerf = performance.now();
  try {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...extraHeaders },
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
  today: () => post<TodayResponse>("/api/today", {}),
  start: () => post<RunView>("/api/run/start", {}),
  next: (runId: string) => post<RunView>("/api/run/next", { runId }),
  answer: (runId: string, round: number, answer: string) =>
    post<AnswerResponse>("/api/run/answer", { runId, round, answer }),
  finish: (runId: string, round: number, reason: "skip" | "timeout") =>
    post<FinishResponse>("/api/run/finish", { runId, round, reason }),
  results: (runId: string) => {
    const key = devKey();
    return post<ResultsResponse>("/api/run/results", { runId }, key ? { "x-mav-dev-key": key } : {});
  },
  /** Development builds only: forget this browser so the day can be replayed. */
  devReset: () => post<object>("/api/dev/reset", {}),
};
