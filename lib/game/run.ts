/**
 * Run engine. The database is the only record of a run: which round is open, when
 * its clock started, and what each finished round earned. The client sends a run
 * id and a round number; it never sends a score or a time.
 *
 * Every change happens in one transaction that locks the run's row, so two
 * requests for the same run are handled one after the other.
 */
import type postgres from "postgres";
import type { Sql } from "../db/connect";
import { recordAnswer } from "./analytics";
import { EARLY_TOLERANCE_MS, GRACE_MS, MAX_ANSWER_LENGTH, MAX_ATTEMPTS, MAX_SCORE, ROUND_MS } from "./config";
import { arlingtonDate } from "./day";
import { normalize, resolveAnswer } from "./normalize";
import type {
  AnswerResponse,
  ApiError,
  Category,
  FinishResponse,
  Outcome,
  PublicRound,
  ResultsResponse,
  RoundEnd,
  RoundResult,
  RunView,
  Tier,
  TodayResponse,
} from "./types";

export interface Ctx {
  sql: Sql;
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

type Tx = postgres.TransactionSql;

interface Answer {
  id: string;
  label: string;
  tier: Tier;
  /** Frozen when the day was published. */
  points: number;
  aliases: string[];
}
interface Question {
  id: string;
  version: number;
  category: Category;
  prompt: string;
  answers: Answer[];
}
interface Run {
  id: string;
  date: string;
  round: number;
  startedAt: number | null;
  attempts: number;
  total: number;
  questions: Question[];
  results: RoundResult[];
}

async function loadQuestions(tx: Tx, date: string): Promise<Question[]> {
  const questions = await tx`
    select q.id, q.version, q.category, q.prompt
    from challenge_questions c
    join questions q on q.id = c.question_id and q.version = c.question_version
    where c.challenge_date = ${date} order by c.position`;
  const answers = await tx`
    select c.position, a.id, a.label, a.tier, a.points, a.aliases
    from challenge_questions c
    join answers a on a.question_id = c.question_id and a.question_version = c.question_version
    where c.challenge_date = ${date} order by c.position, a.position`;
  return questions.map((q, i) => ({
    ...(q as unknown as Omit<Question, "answers">),
    answers: answers.filter((a) => a.position === i) as unknown as Answer[],
  }));
}

function toResult(q: Question, index: number, outcome: Outcome, answerId: string | null, points: number): RoundResult {
  const answer = q.answers.find((a) => a.id === answerId);
  return { index, outcome, answerId, label: answer?.label ?? null, tier: answer?.tier ?? null, points };
}

/** Lock and load a run. Returns null unless it exists and belongs to this browser. */
async function loadRun(tx: Tx, guest: string, where: { id: string } | { date: string }): Promise<Run | null> {
  const [row] = await tx`
    select id, to_char(challenge_date, 'YYYY-MM-DD') as date, current_round, round_started_at, attempts, total
    from guest_runs
    where guest_hash = ${guest}
      and ${"id" in where ? tx`id = ${where.id}` : tx`challenge_date = ${where.date}`}
    for update`;
  if (!row) return null;
  const questions = await loadQuestions(tx, row.date);
  const stored = await tx`select round, outcome, answer_id, points from round_results
    where run_id = ${row.id} order by round`;
  return {
    id: row.id,
    date: row.date,
    round: row.current_round,
    startedAt: row.round_started_at ? (row.round_started_at as Date).getTime() : null,
    attempts: row.attempts,
    total: row.total,
    questions,
    results: stored.map((r) => toResult(questions[r.round], r.round, r.outcome, r.answer_id, r.points)),
  };
}

const done = (run: Run) => run.round >= run.questions.length;
const overdue = (run: Run, now: number) => run.startedAt !== null && now > run.startedAt + ROUND_MS + GRACE_MS;

function roundEnd(run: Run, result: RoundResult): RoundEnd {
  // The score as it stood when that round ended, so a replayed response is identical.
  const score = run.results.slice(0, result.index + 1).reduce((n, r) => n + r.points, 0);
  return { result, score, done: result.index + 1 >= run.questions.length };
}

/** Record the open round and move to the next. Updates `run` to match. */
async function endRound(
  tx: Tx,
  ctx: Ctx,
  run: Run,
  outcome: Outcome,
  answerId: string | null = null,
  points = 0,
): Promise<RoundEnd> {
  const index = run.round;
  const now = new Date(ctx.now());
  await tx`insert into round_results (run_id, round, outcome, answer_id, points, ended_at)
    values (${run.id}, ${index}, ${outcome}, ${answerId}, ${points}, ${now})`;
  run.round += 1;
  run.startedAt = null;
  run.attempts = 0;
  run.total += points;
  const result = toResult(run.questions[index], index, outcome, answerId, points);
  run.results.push(result);
  await tx`update guest_runs
    set current_round = ${run.round}, round_started_at = null, attempts = 0, total = ${run.total},
        completed_at = ${done(run) ? now : null}
    where id = ${run.id}`;
  return roundEnd(run, result);
}

function publicRound(ctx: Ctx, run: Run): PublicRound | null {
  if (run.startedAt === null) return null;
  const q = run.questions[run.round];
  return {
    index: run.round,
    total: run.questions.length,
    category: q.category,
    prompt: q.prompt,
    durationMs: ROUND_MS,
    deadlineAt: run.startedAt + ROUND_MS,
    serverNow: ctx.now(),
  };
}

function view(ctx: Ctx, run: Run): RunView {
  return { runId: run.id, results: [...run.results], score: run.total, done: done(run), round: publicRound(ctx, run) };
}

/**
 * Where this browser stands today. Starts no clock. A round whose time ran out
 * while the player was away is recorded as a timeout.
 */
export async function today(ctx: Ctx, guest: string | null): Promise<TodayResponse> {
  const date = arlingtonDate(ctx.now());
  return await ctx.sql.begin(async (tx) => {
    const [challenge] = await tx`select 1 from daily_challenges where challenge_date = ${date}`;
    if (!challenge) return { date, available: false, run: null };
    const run = guest ? await loadRun(tx, guest, { date }) : null;
    if (run && overdue(run, ctx.now())) await endRound(tx, ctx, run, "timeout");
    return { date, available: true, run: run ? view(ctx, run) : null };
  });
}

/** Open the next round unless one is already running. Its 25-second clock starts here. */
async function openRound(tx: Tx, ctx: Ctx, run: Run): Promise<RunView> {
  if (overdue(run, ctx.now())) await endRound(tx, ctx, run, "timeout");
  if (!done(run) && run.startedAt === null) {
    run.startedAt = ctx.now();
    await tx`update guest_runs set round_started_at = ${new Date(run.startedAt)} where id = ${run.id}`;
  }
  return view(ctx, run);
}

/** Start today's run, or carry on with it if this browser already has one. */
export async function startRun(ctx: Ctx, guest: string): Promise<Res<RunView>> {
  const date = arlingtonDate(ctx.now());
  return await ctx.sql.begin(async (tx): Promise<Res<RunView>> => {
    const [challenge] = await tx`select 1 from daily_challenges where challenge_date = ${date}`;
    if (!challenge) return fail(404, "no_challenge", "There is no challenge today. Check back soon.");
    await tx`insert into guest_runs (guest_hash, challenge_date, created_at)
      values (${guest}, ${date}, ${new Date(ctx.now())}) on conflict (guest_hash, challenge_date) do nothing`;
    const run = (await loadRun(tx, guest, { date }))!;
    return ok(await openRound(tx, ctx, run));
  });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function withRun<T>(
  ctx: Ctx,
  guest: string | null,
  runId: unknown,
  body: (tx: Tx, run: Run) => Promise<Res<T>>,
): Promise<Res<T>> {
  const missing = fail(404, "invalid_run", "Run not found");
  if (!guest || typeof runId !== "string" || !UUID.test(runId)) return missing;
  return (await ctx.sql.begin(async (tx) => {
    const run = await loadRun(tx, guest, { id: runId });
    return run ? body(tx, run) : missing;
  })) as Res<T>;
}

/** Next round of a run, which may have started before midnight. */
export function nextRound(ctx: Ctx, guest: string | null, runId: unknown): Promise<Res<RunView>> {
  return withRun(ctx, guest, runId, async (tx, run) => ok(await openRound(tx, ctx, run)));
}

const isRound = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/**
 * Judge an answer. Boundary: received at or before deadlineAt + GRACE_MS is
 * judged on its merits; strictly later ends the round as expired. Asking about
 * a round that already ended returns what was recorded, so a lost response can
 * be retried and a double submit cannot score twice.
 */
export async function answerRound(
  ctx: Ctx,
  guest: string | null,
  runId: unknown,
  round: unknown,
  answer: unknown,
): Promise<Res<AnswerResponse>> {
  if (typeof answer !== "string" || !isRound(round)) return fail(400, "bad_request", "Invalid request");
  if (answer.length > MAX_ANSWER_LENGTH) return fail(400, "bad_request", "Answer too long");
  return withRun<AnswerResponse>(ctx, guest, runId, async (tx, run) => {
    if (round < run.round) {
      const r = run.results[round];
      return ok({ status: r.outcome === "accepted" ? "accepted" : "expired", ...roundEnd(run, r) });
    }
    if (round !== run.round || run.startedAt === null) return fail(409, "invalid_state", "No active round");
    if (overdue(run, ctx.now())) return ok({ status: "expired", ...(await endRound(tx, ctx, run, "timeout")) });
    if (!answer.trim()) return fail(400, "bad_request", "Answer is empty");
    if (run.attempts >= MAX_ATTEMPTS) return ok({ status: "incorrect", ambiguous: false, limit: true });

    const q = run.questions[run.round];
    const m = resolveAnswer(answer, q.answers);
    recordAnswer({
      questionId: q.id,
      round: run.round,
      raw: answer,
      outcome: m.kind === "match" ? "accepted" : m.kind === "ambiguous" ? "ambiguous" : "incorrect",
      answerId: m.kind === "match" ? m.answer.id : undefined,
    });
    if (m.kind === "match") {
      const a = q.answers.find((x) => x.id === m.answer.id)!;
      return ok({ status: "accepted", ...(await endRound(tx, ctx, run, "accepted", a.id, a.points)) });
    }
    await tx`update guest_runs set attempts = attempts + 1 where id = ${run.id}`;
    const text = normalize(answer);
    if (text) {
      await tx`insert into unmatched_answers (question_id, question_version, normalized)
        values (${q.id}, ${q.version}, ${text})
        on conflict (question_id, question_version, normalized)
        do update set times = unmatched_answers.times + 1`;
    }
    return ok({ status: "incorrect", ambiguous: m.kind === "ambiguous" });
  });
}

/** End a round with 0 points. Skip is always allowed; timeout only at the deadline. */
export async function finishRound(
  ctx: Ctx,
  guest: string | null,
  runId: unknown,
  round: unknown,
  reason: unknown,
): Promise<Res<FinishResponse>> {
  if ((reason !== "skip" && reason !== "timeout") || !isRound(round)) {
    return fail(400, "bad_request", "Invalid request");
  }
  return withRun<FinishResponse>(ctx, guest, runId, async (tx, run) => {
    if (round < run.round) return ok(roundEnd(run, run.results[round]));
    if (round !== run.round || run.startedAt === null) return fail(409, "invalid_state", "No active round");
    if (reason === "timeout" && ctx.now() < run.startedAt + ROUND_MS - EARLY_TOLERANCE_MS) {
      return fail(409, "too_early", "The round is still running");
    }
    return ok(await endRound(tx, ctx, run, overdue(run, ctx.now()) ? "timeout" : reason));
  });
}

/**
 * Round-by-round breakdown, only once all rounds are finished. The answer banks
 * are included only when `reveal` is set, which the route allows for the developer only.
 */
export function runResults(
  ctx: Ctx,
  guest: string | null,
  runId: unknown,
  opts: { reveal?: boolean } = {},
): Promise<Res<ResultsResponse>> {
  return withRun<ResultsResponse>(ctx, guest, runId, async (_tx, run) => {
    if (!done(run)) return fail(403, "not_complete", "Run not complete");
    return ok({
      runId: run.id,
      score: run.total,
      max: MAX_SCORE,
      rounds: run.results.map((r, i) => {
        const q = run.questions[i];
        return {
          ...r,
          prompt: q.prompt,
          category: q.category,
          ...(opts.reveal
            ? {
                accepted: [...q.answers]
                  .sort((a, b) => b.points - a.points)
                  .map(({ label, tier, points }) => ({ label, tier, points })),
              }
            : {}),
        };
      }),
    });
  });
}
