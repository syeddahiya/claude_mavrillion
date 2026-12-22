/** The run engine against a real Postgres. Skipped when TEST_DATABASE_URL is unset. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadContent } from "@/lib/content/format";
import { publish } from "@/lib/content/publish";
import type { Sql } from "@/lib/db/connect";
import { EARLY_TOLERANCE_MS, GRACE_MS, MAX_ATTEMPTS, MAX_SCORE, ROUND_MS } from "@/lib/game/config";
import { guestHash, newGuestId } from "@/lib/game/guest";
import { answerRound, finishRound, nextRound, runResults, startRun, today, type Ctx, type Res } from "@/lib/game/run";
import type { RoundEnd, RunView } from "@/lib/game/types";
import { temporaryDatabase, url } from "./helpers/database";

const NOON = Date.parse("2027-01-04T18:00:00Z"); // noon in Arlington

function val<T>(r: Res<T>): T {
  if (!r.ok) throw new Error(JSON.stringify(r.body));
  return r.value;
}
const code = (r: Res<unknown>) => (r.ok ? "ok" : r.body.code);

describe.skipIf(!url)("run engine", () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  let t = NOON;
  const ctx = () => ({ sql, now: () => t }) as Ctx;
  let best: string[];
  let guest: string;

  beforeAll(async () => {
    ({ sql, drop } = await temporaryDatabase());
    const [sample] = (await loadContent("content/example")).days;
    const questions = sample.questions.map((q) => ({ ...q, source: "test", approvedOn: "2026-12-22" }));
    best = questions.map((q) => q.answers.find((a) => a.tier === "mavrillion")!.label);
    await publish(sql, [{ date: "2027-01-04", questions }, { date: "2027-01-05", questions }], "2027-01-01");
  });
  afterAll(() => drop?.());
  beforeEach(() => {
    t = NOON;
    guest = guestHash(newGuestId())!;
  });

  const start = async () => val(await startRun(ctx(), guest));
  const answer = (v: { runId: string }, round: number, text: unknown, who = guest) =>
    answerRound(ctx(), who, v.runId, round, text);
  const finish = (v: { runId: string }, round: number, reason: string) =>
    finishRound(ctx(), guest, v.runId, round, reason);
  /** Play every remaining round with the best answer. */
  async function complete(v: RunView): Promise<RoundEnd> {
    let end!: RoundEnd;
    for (let i = v.results.length; i < 7; i++) {
      if (i > v.results.length) val(await nextRound(ctx(), guest, v.runId));
      const r = val(await answer(v, i, best[i]));
      if (r.status === "incorrect") throw new Error(`not accepted: ${best[i]}`);
      end = r;
    }
    return end;
  }

  it("reports the day without starting anything", async () => {
    expect(await today(ctx(), null)).toEqual({ date: "2027-01-04", available: true, run: null });
    expect((await today(ctx(), guest)).run).toBeNull();
    t = Date.parse("2027-02-01T18:00:00Z");
    expect((await today(ctx(), guest)).available).toBe(false);
    expect(code(await startRun(ctx(), guest))).toBe("no_challenge");
  });

  it("issues a server deadline and no answers", async () => {
    const v = await start();
    expect(v.round).toMatchObject({ index: 0, total: 7, deadlineAt: t + ROUND_MS, serverNow: t });
    expect(JSON.stringify(v)).not.toMatch(/Texas Hall|aliases|tier/i);
  });

  it("resumes the same run and the same clock, including concurrent starts", async () => {
    const [a, b] = await Promise.all([start(), start()]);
    expect(b.runId).toBe(a.runId);
    expect(b.round!.deadlineAt).toBe(a.round!.deadlineAt);
    t += 10_000;
    const again = (await today(ctx(), guest)).run!;
    expect(again.round!.deadlineAt).toBe(a.round!.deadlineAt);
    expect((await start()).round!.deadlineAt).toBe(a.round!.deadlineAt);
  });

  it("hides a run from any other browser", async () => {
    const v = await start();
    const other = guestHash(newGuestId())!;
    expect(code(await answer(v, 0, "Texas Hall", other))).toBe("invalid_run");
    expect(code(await nextRound(ctx(), other, v.runId))).toBe("invalid_run");
    expect(code(await nextRound(ctx(), null, v.runId))).toBe("invalid_run");
    expect(code(await nextRound(ctx(), guest, "not-a-run"))).toBe("invalid_run");
  });

  it("matches aliases and small typos, lets wrong answers be retried and counts them", async () => {
    const v = await start();
    expect(val(await answer(v, 0, "Eiffel Tower"))).toEqual({ status: "incorrect", ambiguous: false });
    const r = val(await answer(v, 0, "Nedderman Hal"));
    expect(r.status === "accepted" && r.result.points).toBe(45);
    const [row] = await sql`select times from unmatched_answers where normalized = 'eiffel tower'`;
    expect(row.times).toBeGreaterThan(0);
  });

  it("rejects empty, non-string and overlong input", async () => {
    const v = await start();
    for (const bad of ["   ", 7, "x".repeat(101)]) expect(code(await answer(v, 0, bad))).toBe("bad_request");
    expect(code(await answerRound(ctx(), guest, v.runId, "0", "UC"))).toBe("bad_request");
  });

  it("stops judging after the guess limit", async () => {
    const v = await start();
    for (let i = 0; i < MAX_ATTEMPTS; i++) val(await answer(v, 0, "zzzz"));
    expect(val(await answer(v, 0, "Texas Hall"))).toEqual({ status: "incorrect", ambiguous: false, limit: true });
    expect(val(await finish(v, 0, "skip")).score).toBe(0);
  });

  it("scores a round once, and repeats the recorded result on a retry", async () => {
    const v = await start();
    const [a, b] = await Promise.all([answer(v, 0, "Texas Hall"), answer(v, 0, "Pickard Hall")]);
    expect(val(a)).toEqual(val(b));
    expect(val(await finish(v, 0, "skip"))).toMatchObject({ score: val(a).status === "accepted" ? (val(a) as RoundEnd).score : -1 });
    const [{ count }] = await sql`select count(*)::int as count from round_results where run_id = ${v.runId}`;
    expect(count).toBe(1);
    expect(code(await answer(v, 1, "Cooper Street"))).toBe("invalid_state"); // not opened yet
  });

  it("judges answers received at deadline + grace and expires the next millisecond", async () => {
    const v = await start();
    t = v.round!.deadlineAt + GRACE_MS;
    expect(val(await answer(v, 0, "Texas Hall")).status).toBe("accepted");
    const w = val(await nextRound(ctx(), guest, v.runId));
    t = w.round!.deadlineAt + GRACE_MS + 1;
    const late = val(await answer(v, 1, "Cooper Street"));
    expect(late.status === "expired" && late.result).toMatchObject({ outcome: "timeout", points: 0 });
  });

  it("only allows a timeout at the deadline", async () => {
    const v = await start();
    t = v.round!.deadlineAt - EARLY_TOLERANCE_MS - 1;
    expect(code(await finish(v, 0, "timeout"))).toBe("too_early");
    t += 1;
    expect(val(await finish(v, 0, "timeout")).result.outcome).toBe("timeout");
  });

  it("records a round that expired while the player was away", async () => {
    await start();
    t += 60_000;
    const back = (await today(ctx(), guest)).run!;
    expect(back.results.map((r) => r.outcome)).toEqual(["timeout"]);
    expect(back.round).toBeNull();
    expect((await start()).round!.index).toBe(1);
  });

  it("scores a perfect run 700, allows one run a day and releases results only then", async () => {
    const v = await start();
    expect(code(await runResults(ctx(), guest, v.runId))).toBe("not_complete");
    const end = await complete(v);
    expect(end).toMatchObject({ score: MAX_SCORE, done: true });
    expect(await start()).toMatchObject({ runId: v.runId, done: true, round: null, score: MAX_SCORE });
    const res = val(await runResults(ctx(), guest, v.runId));
    expect(res.rounds).toHaveLength(7);
    expect(res.rounds.some((r) => "accepted" in r)).toBe(false);
    const dev = val(await runResults(ctx(), guest, v.runId, { reveal: true }));
    expect(dev.rounds[0].accepted!.length).toBeGreaterThan(5);
    const [row] = await sql`select total, completed_at from guest_runs where id = ${v.runId}`;
    expect(row).toMatchObject({ total: MAX_SCORE });
    expect(row.completed_at).not.toBeNull();
  });

  it("finishes a run on the day it began, and starts a new one after midnight", async () => {
    t = Date.parse("2027-01-05T05:59:50Z"); // ten seconds before midnight in Arlington
    const v = await start();
    t += 20_000;
    expect(val(await answer(v, 0, "Texas Hall")).status).toBe("accepted");
    expect(await today(ctx(), guest)).toMatchObject({ date: "2027-01-05", run: null });
    expect((await start()).runId).not.toBe(v.runId);
    expect(val(await nextRound(ctx(), guest, v.runId)).round!.index).toBe(1);
  });
});
