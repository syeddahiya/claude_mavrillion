import { describe, expect, it } from "vitest";
import { initialState, reducer, type Action, type GameState } from "@/lib/game/machine";
import type { PublicRound, RoundResult, RunView } from "@/lib/game/types";

const round: PublicRound = {
  index: 0, total: 7, category: "Geography", prompt: "p", durationMs: 25000, deadlineAt: 1, serverNow: 0,
};
const res = (index: number, points: number): RoundResult => ({
  index, outcome: points ? "accepted" : "skip", answerId: null, label: null, tier: null, points,
});
const view = (round_: PublicRound | null = round, over: Partial<RunView> = {}): RunView => ({
  runId: "r", results: [], score: 0, done: false, round: round_, ...over,
});
const run = (actions: Action[], from: GameState = initialState) => actions.reduce(reducer, from);

function toQuestion(): GameState {
  return run([
    { type: "START_RUN" },
    { type: "ROUND_LOADED", key: 1, view: view() },
  ]);
}

describe("state machine", () => {
  it("walks the happy path through a round and into the next", () => {
    let s = toQuestion();
    expect(s.phase).toBe("QUESTION_ACTIVE");
    s = run([
      { type: "SUBMIT", key: 1 },
      { type: "ROUND_ENDED", key: 1, result: res(0, 45), score: 45, done: false },
      { type: "REVEAL_DONE", key: 1 },
      { type: "MOVE_DONE", key: 1 },
      { type: "CONTINUE", key: 1 },
    ], s);
    expect(s.phase).toBe("STARTING_ROUND");
    expect(s.key).toBe(2);
    expect(s.score).toBe(45);
  });
  it("incorrect answers return to QUESTION_ACTIVE; network errors are a separate hint", () => {
    let s = run([{ type: "SUBMIT", key: 1 }, { type: "ANSWER_INCORRECT", key: 1, ambiguous: false }], toQuestion());
    expect(s).toMatchObject({ phase: "QUESTION_ACTIVE", hint: "incorrect", incorrect: 1 });
    s = run([{ type: "SUBMIT", key: 1 }, { type: "REQUEST_FAILED", key: 1 }], s);
    expect(s).toMatchObject({ phase: "QUESTION_ACTIVE", hint: "network", incorrect: 1 });
  });
  it("ignores duplicate submissions while validating", () => {
    const s = run([{ type: "SUBMIT", key: 1 }], toQuestion());
    expect(reducer(s, { type: "SUBMIT", key: 1 })).toBe(s);
  });
  it("ignores stale callbacks from an earlier round", () => {
    const s = run([
      { type: "SUBMIT", key: 1 },
      { type: "ROUND_ENDED", key: 1, result: res(0, 10), score: 10, done: false },
      { type: "REVEAL_DONE", key: 1 }, { type: "MOVE_DONE", key: 1 }, { type: "CONTINUE", key: 1 },
      { type: "ROUND_LOADED", key: 2, view: view({ ...round, index: 1 }) },
    ], toQuestion());
    expect(s.phase).toBe("QUESTION_ACTIVE");
    // Round-1 timer / response firing late must not touch round 2.
    for (const a of [
      { type: "TIME_UP", key: 1 }, { type: "SKIP", key: 1 }, { type: "SUBMIT", key: 1 },
      { type: "ROUND_ENDED", key: 1, result: res(0, 100), score: 999, done: false },
    ] as Action[]) expect(reducer(s, a)).toBe(s);
  });
  it("rejects invalid transitions", () => {
    const s = toQuestion();
    expect(reducer(s, { type: "CONTINUE", key: 1 })).toBe(s);
    expect(reducer(s, { type: "REVEAL_DONE", key: 1 })).toBe(s);
    expect(reducer(initialState, { type: "SUBMIT", key: 0 })).toBe(initialState);
    expect(reducer(s, { type: "START_RUN" })).toBe(s);
  });
  it("does not let CONTINUE skip the vehicle movement", () => {
    const s = run([
      { type: "SUBMIT", key: 1 },
      { type: "ROUND_ENDED", key: 1, result: res(0, 10), score: 10, done: false },
      { type: "REVEAL_DONE", key: 1 },
    ], toQuestion());
    expect(reducer(s, { type: "CONTINUE", key: 1 })).toBe(s);
  });
  it("timeout and skip route through validation; TIME_UP is ignored while an answer is in flight", () => {
    const t = run([{ type: "TIME_UP", key: 1 }], toQuestion());
    expect(t).toMatchObject({ phase: "VALIDATING_ANSWER", pendingFinish: "timeout" });
    const k = run([{ type: "SKIP", key: 1 }], toQuestion());
    expect(k.pendingFinish).toBe("skip");
    const inflight = run([{ type: "SUBMIT", key: 1 }], toQuestion());
    expect(reducer(inflight, { type: "TIME_UP", key: 1 })).toBe(inflight);
  });
  it("seventh round goes FINAL_PARKING then RESULTS with server score", () => {
    const s = run([
      { type: "SUBMIT", key: 1 },
      { type: "ROUND_ENDED", key: 1, result: res(6, 100), score: 700, done: true },
      { type: "REVEAL_DONE", key: 1 }, { type: "MOVE_DONE", key: 1 }, { type: "CONTINUE", key: 1 },
    ], toQuestion());
    expect(s.phase).toBe("FINAL_PARKING");
    const r = reducer(s, { type: "PARK_DONE", key: 1 });
    expect(r).toMatchObject({ phase: "RESULTS", score: 700 });
  });
  it("loading failure on the first round returns to the intro with an error", () => {
    const s = run([{ type: "START_RUN" }, { type: "LOAD_FAILED", key: 1, message: "x" }]);
    expect(s).toMatchObject({ phase: "INTRO", error: "x" });
  });
  it("resumes the server's run, and parks directly when it is already finished", () => {
    const results = [res(0, 45), res(1, 0)];
    let s = run([{ type: "START_RUN", resume: view(null, { results, score: 45 }) }]);
    expect(s).toMatchObject({ phase: "STARTING_ROUND", runId: "r", score: 45 });
    s = reducer(s, { type: "ROUND_LOADED", key: 1, view: view({ ...round, index: 2 }, { results, score: 45 }) });
    expect(s).toMatchObject({ phase: "QUESTION_ACTIVE", score: 45 });
    expect(s.results).toHaveLength(2);
    const d = run([{ type: "START_RUN", resume: view(null, { done: true, score: 700 }) }]);
    expect(d).toMatchObject({ phase: "FINAL_PARKING", score: 700 });
  });
  it("goes to parking if the last round expired while the player was away", () => {
    const s = run([
      { type: "START_RUN", resume: view(null, {}) },
      { type: "ROUND_LOADED", key: 1, view: view(null, { done: true, score: 10 }) },
    ]);
    expect(s.phase).toBe("FINAL_PARKING");
  });
});
