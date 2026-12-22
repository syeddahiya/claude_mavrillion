import { afterEach, describe, expect, it } from "vitest";
import { devChallenge } from "@/data/challenge";
import { memorySink, setAnswerSink } from "@/lib/game/analytics";
import { answerRound, beginRound, runResults, finishRound, type Ctx } from "@/lib/game/run";
import type { BeginResponse } from "@/lib/game/types";

function val<T>(r: { ok: true; value: T } | { ok: false; body: unknown }): T {
  if (!r.ok) throw new Error(JSON.stringify(r.body));
  return r.value;
}

describe("anonymous answer analytics", () => {
  afterEach(() => setAnswerSink(null));

  it("records judged answers without run tokens and counts frequent rejections", () => {
    const m = memorySink();
    setAnswerSink(m.sink);
    const ctx: Ctx = { questions: devChallenge, now: () => 1_000_000 };
    const b: BeginResponse = val(beginRound(ctx));
    val(answerRound(ctx, b.token, "Zzzz"));
    val(answerRound(ctx, b.token, "  ZZZZ! "));
    const best = devChallenge[0].answers.find((a) => a.tier === "mavrillion")!;
    val(answerRound(ctx, b.token, best.label));
    expect(m.events).toHaveLength(3);
    expect(m.top("incorrect", devChallenge[0].id)).toEqual([["zzzz", 2]]);
    expect(m.events[2]).toMatchObject({ outcome: "accepted", answerId: best.id, questionId: devChallenge[0].id, round: 0 });
    for (const e of m.events) expect(JSON.stringify(e)).not.toContain(b.token);
  });

  it("never breaks gameplay when the sink throws", () => {
    setAnswerSink(() => {
      throw new Error("down");
    });
    const ctx: Ctx = { questions: devChallenge, now: () => 1_000_000 };
    const b: BeginResponse = val(beginRound(ctx));
    expect(val(answerRound(ctx, b.token, "Zzzz"))).toMatchObject({ status: "incorrect" });
  });

  it("player results carry no answer banks, aliases or unused rarities", () => {
    const ctx: Ctx = { questions: devChallenge, now: () => 1_000_000 };
    let b: BeginResponse = val(beginRound(ctx));
    let end = val(finishRound(ctx, b.token, "skip"));
    for (let i = 1; i < devChallenge.length; i++) {
      b = val(beginRound(ctx, end.token));
      end = val(finishRound(ctx, b.token, "skip"));
    }
    const body = JSON.stringify(val(runResults(ctx, end.token)));
    expect(body).not.toContain('"accepted":[');
    expect(body).not.toContain("aliases");
    for (const q of devChallenge) for (const a of q.answers) expect(body).not.toContain(`"${a.label}"`);
  });
});
