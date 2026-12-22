import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { recordAnswer } from "./analytics";
import {
  EARLY_TOLERANCE_MS,
  GRACE_MS,
  MAX_ANSWER_LENGTH,
  MAX_SCORE,
  ROUND_MS,
  pointsForTier,
} from "./config";
import { resolveAnswer } from "./normalize";
import type {
  AnswerResponse,
  ApiError,
  BeginResponse,
  FinishResponse,
  Outcome,
  PublicRound,
  Question,
  ResultsResponse,
  RoundEnd,
  RoundResult,
} from "./types";

/**
 * Stateless run engine. The server keeps no memory between requests: the whole
 * run (id, round index, active round start, per-round results) lives in an
 * HMAC-signed token that the client carries and the server re-verifies. The
 * client never reports a score; it can only present tokens the server issued.
 *
 * LIMITATION: because nothing is stored, a client can replay an earlier token
 * (for example, answer a round again within that round's original deadline, or
 * re-submit an old token after the run). Closing this needs the database from
 * the backend milestone. Deadlines still bound each replay window.
 */
interface StoredResult {
  o: Outcome;
  a: string | null;
  p: number;
}
interface RunState {
  v: 1;
  runId: string;
  /** Index of the current round (== total when the run is complete). */
  i: number;
  /** Server start time of the active round, or null between rounds. */
  s: number | null;
  r: StoredResult[];
}

export interface Ctx {
  questions: Question[];
  now: () => number;
}

export type Fail = { ok: false; status: number; body: ApiError };
export type Ok<T> = { ok: true; value: T };
export type Res<T> = Ok<T> | Fail;

const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
const fail = (status: number, code: ApiError["code"], error: string): Fail => ({
  ok: false,
  status,
  body: { error, code },
});

function secret(): string {
  const s = process.env.ROUND_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("ROUND_SECRET must be set in production");
  }
  return "dev-only-round-secret";
}
const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function encodeRun(state: RunState): string {
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function decodeRun(token: unknown): RunState | null {
  if (typeof token !== "string" || token.length > 2000) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const a = Buffer.from(sig);
  const b = Buffer.from(sign(payload));
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const s = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as RunState;
    return s.v === 1 && Array.isArray(s.r) ? s : null;
  } catch {
    return null;
  }
}

const score = (s: RunState) => s.r.reduce((n, r) => n + r.p, 0);

function publicRound(ctx: Ctx, s: RunState, startedAt: number): PublicRound {
  const q = ctx.questions[s.i];
  return {
    index: s.i,
    total: ctx.questions.length,
    category: q.category,
    prompt: q.prompt,
    durationMs: ROUND_MS,
    deadlineAt: startedAt + ROUND_MS,
    serverNow: ctx.now(),
  };
}

function toResult(ctx: Ctx, index: number, r: StoredResult): RoundResult {
  const answer = ctx.questions[index].answers.find((x) => x.id === r.a);
  return {
    index,
    outcome: r.o,
    answerId: r.a,
    label: answer?.label ?? null,
    tier: answer?.tier ?? null,
    points: r.p,
  };
}

function advance(ctx: Ctx, s: RunState, r: StoredResult): RoundEnd {
  const next: RunState = { ...s, i: s.i + 1, s: null, r: [...s.r, r] };
  return {
    token: encodeRun(next),
    result: toResult(ctx, s.i, r),
    score: score(next),
    done: next.i >= ctx.questions.length,
  };
}

/** Start a new run (token omitted) or the next round (token between rounds). */
export function beginRound(ctx: Ctx, token?: unknown): Res<BeginResponse> {
  let s: RunState;
  if (token === undefined || token === null) {
    s = { v: 1, runId: randomUUID(), i: 0, s: null, r: [] };
  } else {
    const d = decodeRun(token);
    if (!d) return fail(400, "invalid_token", "Invalid run");
    s = d;
  }
  if (s.i >= ctx.questions.length) return fail(409, "invalid_state", "Run already complete");
  if (s.s !== null) return fail(409, "invalid_state", "A round is already active");
  const startedAt = ctx.now();
  const active: RunState = { ...s, s: startedAt };
  return ok({
    token: encodeRun(active),
    runId: s.runId,
    round: publicRound(ctx, active, startedAt),
  });
}

function activeRun(ctx: Ctx, token: unknown): Res<RunState & { s: number }> {
  const s = decodeRun(token);
  if (!s) return fail(400, "invalid_token", "Invalid run");
  if (s.i >= ctx.questions.length || s.s === null) {
    return fail(409, "invalid_state", "No active round");
  }
  return ok(s as RunState & { s: number });
}

/**
 * Judge an answer. Boundary: received at or before deadlineAt + GRACE_MS is
 * judged on its merits; strictly later ends the round as expired. A wrong
 * answer returns no new token (the round stays open for retries).
 */
export function answerRound(ctx: Ctx, token: unknown, answer: unknown): Res<AnswerResponse> {
  if (typeof answer !== "string") return fail(400, "bad_request", "Invalid request");
  if (answer.length > MAX_ANSWER_LENGTH) return fail(400, "bad_request", "Answer too long");
  const run = activeRun(ctx, token);
  if (!run.ok) return run;
  const s = run.value;
  const now = ctx.now();
  if (now > s.s + ROUND_MS + GRACE_MS) {
    return ok({ status: "expired", ...advance(ctx, s, { o: "timeout", a: null, p: 0 }) });
  }
  if (!answer.trim()) return fail(400, "bad_request", "Answer is empty");
  const q = ctx.questions[s.i];
  const m = resolveAnswer(answer, q.answers);
  recordAnswer({
    questionId: q.id,
    round: s.i,
    raw: answer,
    outcome: m.kind === "match" ? "accepted" : m.kind === "ambiguous" ? "ambiguous" : "incorrect",
    answerId: m.kind === "match" ? m.answer.id : undefined,
  });
  if (m.kind !== "match") return ok({ status: "incorrect", ambiguous: m.kind === "ambiguous" });
  const points = pointsForTier(m.answer.tier);
  return ok({
    status: "accepted",
    ...advance(ctx, s, { o: "accepted", a: m.answer.id, p: points }),
  });
}

/** End a round with 0 points. Skip is always allowed; timeout only at the deadline. */
export function finishRound(ctx: Ctx, token: unknown, reason: unknown): Res<FinishResponse> {
  if (reason !== "skip" && reason !== "timeout") return fail(400, "bad_request", "Invalid request");
  const run = activeRun(ctx, token);
  if (!run.ok) return run;
  const s = run.value;
  if (reason === "timeout" && ctx.now() < s.s + ROUND_MS - EARLY_TOLERANCE_MS) {
    return fail(409, "too_early", "The round is still running");
  }
  return ok(advance(ctx, s, { o: reason, a: null, p: 0 }));
}

/**
 * Round-by-round breakdown, only once all rounds are finished. The answer banks
 * are included only when `reveal` is set, which the route allows for the developer only.
 */
export function runResults(ctx: Ctx, token: unknown, opts: { reveal?: boolean } = {}): Res<ResultsResponse> {
  const s = decodeRun(token);
  if (!s) return fail(400, "invalid_token", "Invalid run");
  if (s.i < ctx.questions.length) return fail(403, "not_complete", "Run not complete");
  return ok({
    runId: s.runId,
    score: score(s),
    max: MAX_SCORE,
    rounds: s.r.map((r, i) => {
      const q = ctx.questions[i];
      return {
        ...toResult(ctx, i, r),
        prompt: q.prompt,
        category: q.category,
        ...(opts.reveal
          ? {
              accepted: [...q.answers]
                .sort((a, b) => pointsForTier(b.tier) - pointsForTier(a.tier))
                .map((a) => ({ label: a.label, tier: a.tier, points: pointsForTier(a.tier) })),
            }
          : {}),
      };
    }),
  });
}
