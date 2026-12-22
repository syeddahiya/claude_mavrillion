import { describe, expect, it } from "vitest";
import { devChallenge } from "@/data/challenge";
import { EARLY_TOLERANCE_MS, GRACE_MS, MAX_SCORE, ROUND_MS } from "@/lib/game/config";
import { answerRound, beginRound, decodeRun, finishRound, runResults, type Ctx } from "@/lib/game/run";
import type { AnswerResponse, BeginResponse, RoundEnd } from "@/lib/game/types";

function setup() {
  let t = 1_000_000;
  const ctx: Ctx = { questions: devChallenge, now: () => t };
  return { ctx, at: (ms: number) => (t = ms), advance: (ms: number) => (t += ms), clock: () => t };
}
function val<T>(r: { ok: true; value: T } | { ok: false; body: unknown }): T {
  if (!r.ok) throw new Error(JSON.stringify(r.body));
  return r.value;
}
/** Best answer id per question, for building perfect and mixed runs. */
const best = devChallenge.map((q) => q.answers.find((a) => a.tier === "mavrillion")!.label);
const worst = devChallenge.map((q) => q.answers.find((a) => a.tier === "common" || a.tier === "familiar")!.label);

function play(ctx: Ctx, advance: (n: number) => void, answers: Array<string | "skip" | "timeout">) {
  let b: BeginResponse = val(beginRound(ctx));
  let end!: RoundEnd;
  answers.forEach((a, i) => {
    if (i > 0) b = val(beginRound(ctx, end.token));
    if (a === "skip") end = val(finishRound(ctx, b.token, "skip"));
    else if (a === "timeout") {
      advance(ROUND_MS);
      end = val(finishRound(ctx, b.token, "timeout"));
    } else {
      const r = val(answerRound(ctx, b.token, a)) as AnswerResponse;
      if (r.status === "incorrect") throw new Error(`not accepted: ${a}`);
      end = r;
    }
    advance(100);
  });
  return end;
}

describe("round start", () => {
  it("issues a server-absolute 25 s deadline and no answers", () => {
    const { ctx, clock } = setup();
    const b = val(beginRound(ctx));
    expect(b.round.deadlineAt).toBe(clock() + ROUND_MS);
    expect(b.round.serverNow).toBe(clock());
    expect(b.round.index).toBe(0);
    expect(b.round.total).toBe(7);
    expect(JSON.stringify(b)).not.toMatch(/Texas Hall|aliases|tier/i);
  });
  it("rejects starting a second round while one is active, and forged tokens", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    expect(beginRound(ctx, b.token).ok).toBe(false);
    expect(beginRound(ctx, "garbage").ok).toBe(false);
    expect(beginRound(ctx, b.token.slice(0, -2) + "xx").ok).toBe(false);
  });
});

describe("answers", () => {
  it("accepts canonical answers and aliases with identical points", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    const a = val(answerRound(ctx, b.token, "Texas Hall"));
    const c = val(answerRound(ctx, b.token, "tx hall")); // too far from "Texas Hall" for fuzzy matching
    expect(a.status).toBe("accepted");
    expect(c.status).toBe("incorrect");
    const uc = val(answerRound(ctx, b.token, "UC"));
    const full = val(answerRound(ctx, b.token, "University Center"));
    expect(uc.status === "accepted" && full.status === "accepted" && uc.result.points === full.result.points).toBe(true);
  });
  it("lets a wrong answer be retried and returns no new token", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    const w = val(answerRound(ctx, b.token, "Eiffel Tower"));
    expect(w).toEqual({ status: "incorrect", ambiguous: false });
    expect(val(answerRound(ctx, b.token, "Texas Hall")).status).toBe("accepted");
  });
  it("accepts a minor spelling error at the same score as the canonical answer", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    const r = val(answerRound(ctx, b.token, "Nedderman Hal"));
    expect(r.status === "accepted" && r.result.points).toBe(45);
  });
  it("rejects empty, non-string and overlong input as bad requests (not incorrect answers)", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    expect(answerRound(ctx, b.token, "   ").ok).toBe(false);
    expect(answerRound(ctx, b.token, 7).ok).toBe(false);
    expect(answerRound(ctx, b.token, "x".repeat(101)).ok).toBe(false);
  });
  it("ends the round after an accepted answer: the same token cannot be advanced again from new state", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    const first = val(answerRound(ctx, b.token, "Texas Hall")) as RoundEnd;
    // The returned token is between rounds: no active round to answer or finish.
    expect(answerRound(ctx, first.token, "Texas Hall").ok).toBe(false);
    expect(finishRound(ctx, first.token, "skip").ok).toBe(false);
    expect(first.score).toBe(25);
  });
});

describe("deadline boundary", () => {
  it("judges answers received at deadline + grace, expires the next millisecond", () => {
    const a = setup();
    const b = val(beginRound(a.ctx));
    const start = b.round.deadlineAt - ROUND_MS;
    a.at(start + ROUND_MS + GRACE_MS);
    expect(val(answerRound(a.ctx, b.token, "Texas Hall")).status).toBe("accepted");

    const c = setup();
    const b2 = val(beginRound(c.ctx));
    c.at(b2.round.deadlineAt + GRACE_MS + 1);
    const late = val(answerRound(c.ctx, b2.token, "Texas Hall"));
    expect(late.status).toBe("expired");
    expect(late.status === "expired" && late.result).toMatchObject({ outcome: "timeout", points: 0 });
  });
  it("only allows a timeout request at the deadline (small skew tolerance)", () => {
    const { ctx, at } = setup();
    const b = val(beginRound(ctx));
    at(b.round.deadlineAt - EARLY_TOLERANCE_MS - 1);
    const early = finishRound(ctx, b.token, "timeout");
    expect(early.ok === false && early.body.code).toBe("too_early");
    at(b.round.deadlineAt - EARLY_TOLERANCE_MS);
    expect(finishRound(ctx, b.token, "timeout").ok).toBe(true);
  });
  it("allows skip at any time", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    expect(val(finishRound(ctx, b.token, "skip")).result.outcome).toBe("skip");
  });
});

describe("seven-round progression and scoring", () => {
  it("perfect run scores exactly 700 and the bank is released only afterwards", () => {
    const { ctx, advance } = setup();
    const end = play(ctx, advance, best);
    expect(end.score).toBe(MAX_SCORE);
    expect(end.done).toBe(true);
    const res = val(runResults(ctx, end.token, { reveal: true }));
    expect(res.score).toBe(700);
    expect(res.rounds).toHaveLength(7);
    expect(res.rounds[0].accepted!.length).toBeGreaterThan(5);
  });
  it("zero run (skips and timeouts) scores 0 and still completes", () => {
    const { ctx, advance } = setup();
    const end = play(ctx, advance, ["skip", "timeout", "skip", "timeout", "skip", "timeout", "skip"]);
    expect(end.score).toBe(0);
    const res = val(runResults(ctx, end.token));
    expect(res.rounds.map((r) => r.outcome)).toEqual(["skip", "timeout", "skip", "timeout", "skip", "timeout", "skip"]);
    expect(res.rounds.every((r) => r.points === 0)).toBe(true);
  });
  it("mixed run: cumulative score is the sum, and round index advances once per round", () => {
    const { ctx, advance } = setup();
    const end = play(ctx, advance, [worst[0], "skip", best[2], worst[3], "timeout", best[5], worst[6]]);
    const state = decodeRun(end.token)!;
    expect(state.i).toBe(7);
    expect(end.score).toBe(state.r.reduce((n, r) => n + r.p, 0));
  });
  it("refuses results and further rounds before/after completion", () => {
    const { ctx, advance } = setup();
    const b = val(beginRound(ctx));
    const r = runResults(ctx, b.token);
    expect(r.ok === false && r.body.code).toBe("not_complete");
    const end = play(ctx, advance, best);
    expect(beginRound(ctx, end.token).ok).toBe(false);
  });
  it("keeps the answer bank from players even after completion", () => {
    const { ctx, advance } = setup();
    const end = play(ctx, advance, best);
    const res = val(runResults(ctx, end.token));
    expect(res.rounds).toHaveLength(7);
    expect(res.rounds.every((r) => r.accepted === undefined)).toBe(true);
    expect(JSON.stringify(res)).not.toMatch(/"accepted":|aliases/);
  });
  it("never leaks the answer bank before completion", () => {
    const { ctx } = setup();
    const b = val(beginRound(ctx));
    const w = answerRound(ctx, b.token, "nonsense");
    expect(JSON.stringify(w)).not.toMatch(/label|aliases/);
    expect(runResults(ctx, b.token).ok).toBe(false);
  });
});
