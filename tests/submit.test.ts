import { describe, expect, it } from "vitest";
import { sampleQuestion } from "@/data/sampleQuestion";
import { GRACE_MS, evaluateSubmission } from "@/lib/game/submit";
import { createRoundToken, verifyRoundToken } from "@/lib/game/token";

const q = sampleQuestion;
const t0 = 1_000_000;
const token = createRoundToken(q.id, t0);

describe("tokens", () => {
  it("round-trips and rejects tampering", () => {
    expect(verifyRoundToken(token)).toEqual({ questionId: q.id, startedAt: t0 });
    expect(verifyRoundToken(token.replace(`.${t0}.`, `.${t0 + 99999}.`))).toBeNull();
    expect(verifyRoundToken("garbage")).toBeNull();
  });
});

describe("evaluateSubmission", () => {
  it("accepts a valid answer and returns tier and points", () => {
    const r = evaluateSubmission(q, token, "texas hall", t0 + 5000);
    expect(r).toEqual({
      ok: true,
      response: {
        status: "accepted",
        answerId: "texas-hall",
        label: "Texas Hall",
        tier: "familiar",
        points: 25,
      },
    });
  });
  it("accepts aliases", () => {
    const r = evaluateSubmission(q, token, "UC", t0 + 1000);
    expect(r.ok && r.response.status === "accepted" && r.response.points).toBe(10);
  });
  it("reports incorrect answers without leaking the answer bank", () => {
    const r = evaluateSubmission(q, token, "Eiffel Tower", t0 + 1000);
    expect(r).toEqual({ ok: true, response: { status: "incorrect" } });
  });
  it("enforces the deadline on the server", () => {
    const late = t0 + q.durationMs + GRACE_MS + 1;
    expect(evaluateSubmission(q, token, "texas hall", late)).toEqual({
      ok: true,
      response: { status: "expired" },
    });
    expect(evaluateSubmission(q, token, "texas hall", t0 + q.durationMs).ok).toBe(true);
  });
  it("rejects bad input and forged tokens", () => {
    expect(evaluateSubmission(q, 5, "x", t0).ok).toBe(false);
    expect(evaluateSubmission(q, token, 5, t0).ok).toBe(false);
    expect(evaluateSubmission(q, "a.b.c", "x", t0).ok).toBe(false);
    expect(evaluateSubmission(q, token, "x".repeat(101), t0).ok).toBe(false);
  });
});
