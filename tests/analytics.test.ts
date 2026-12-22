/** Answer analytics through the run engine. Skipped when TEST_DATABASE_URL is unset. */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { loadContent } from "@/lib/content/format";
import { publish } from "@/lib/content/publish";
import type { Sql } from "@/lib/db/connect";
import { memorySink, setAnswerSink } from "@/lib/game/analytics";
import { guestHash, newGuestId } from "@/lib/game/guest";
import { answerRound, finishRound, nextRound, runResults, startRun, type Ctx, type Res } from "@/lib/game/run";
import { temporaryDatabase, url } from "./helpers/database";

function val<T>(r: Res<T>): T {
  if (!r.ok) throw new Error(JSON.stringify(r.body));
  return r.value;
}

describe.skipIf(!url)("anonymous answer analytics", () => {
  let sql: Sql;
  let drop: () => Promise<void>;
  let questions: Awaited<ReturnType<typeof loadContent>>["days"][number]["questions"];
  const ctx = (): Ctx => ({ sql, now: () => Date.parse("2027-01-04T18:00:00Z") });

  beforeAll(async () => {
    ({ sql, drop } = await temporaryDatabase());
    const [sample] = (await loadContent("content/example")).days;
    questions = sample.questions.map((q) => ({ ...q, source: "test", approvedOn: "2026-12-22" }));
    await publish(sql, [{ date: "2027-01-04", questions }], "2027-01-01");
  });
  afterAll(() => drop?.());
  afterEach(() => setAnswerSink(null));

  const start = async () => {
    const guest = guestHash(newGuestId())!;
    const { runId } = val(await startRun(ctx(), guest));
    return { guest, runId, say: (text: string) => answerRound(ctx(), guest, runId, 0, text) };
  };

  it("records judged answers without run ids and counts frequent rejections", async () => {
    const m = memorySink();
    setAnswerSink(m.sink);
    const run = await start();
    val(await run.say("Zzzz"));
    val(await run.say("  ZZZZ! "));
    const best = questions[0].answers.find((a) => a.tier === "mavrillion")!;
    val(await run.say(best.label));
    val(await run.say(best.label)); // a retry of a finished round is not a new answer
    expect(m.events).toHaveLength(3);
    expect(m.top("incorrect", questions[0].id)).toEqual([["zzzz", 2]]);
    expect(m.events[2]).toMatchObject({ outcome: "accepted", answerId: best.id, questionId: questions[0].id, round: 0 });
    for (const e of m.events) expect(JSON.stringify(e)).not.toContain(run.runId);
  });

  it("never breaks gameplay when the sink throws", async () => {
    setAnswerSink(() => {
      throw new Error("down");
    });
    expect(val(await (await start()).say("Zzzz"))).toMatchObject({ status: "incorrect" });
  });

  it("player results carry no answer banks, aliases or unused rarities", async () => {
    const { guest, runId } = await start();
    for (let i = 0; i < questions.length; i++) {
      if (i > 0) val(await nextRound(ctx(), guest, runId));
      val(await finishRound(ctx(), guest, runId, i, "skip"));
    }
    const body = JSON.stringify(val(await runResults(ctx(), guest, runId)));
    expect(body).not.toContain('"accepted":[');
    expect(body).not.toContain("aliases");
    for (const q of questions) for (const a of q.answers) expect(body).not.toContain(`"${a.label}"`);
  });
});
