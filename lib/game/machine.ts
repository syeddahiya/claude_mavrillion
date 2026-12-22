import type { PublicRound, ResultsResponse, RoundResult, RunView } from "./types";

/**
 * Pure game state machine. It holds no timers and calls no APIs; effects live
 * in <Game />. Every async event carries the `key` of the round it belongs to,
 * and the reducer drops events whose key or phase no longer matches, so late
 * callbacks from a previous round cannot affect the current one.
 */
export type Phase =
  | "INTRO"
  | "STARTING_ROUND"
  | "QUESTION_ACTIVE"
  | "VALIDATING_ANSWER"
  | "ANSWER_REVEAL"
  | "VEHICLE_MOVEMENT"
  | "FINAL_PARKING"
  | "RESULTS";

export type Hint = "none" | "incorrect" | "ambiguous" | "network" | "limit";

export interface GameState {
  phase: Phase;
  /** Increments whenever a new round (or run) begins. */
  key: number;
  runId: string | null;
  round: PublicRound | null;
  /** Authoritative: copied from server responses, never computed here. */
  score: number;
  results: RoundResult[];
  incorrect: number;
  hint: Hint;
  /** The finish call (skip/timeout) the effect layer should make while validating. */
  pendingFinish: "skip" | "timeout" | null;
  moveDone: boolean;
  done: boolean;
  summary: ResultsResponse | null;
  error: string | null;
}

export const initialState: GameState = {
  phase: "INTRO",
  key: 0,
  runId: null,
  round: null,
  score: 0,
  results: [],
  incorrect: 0,
  hint: "none",
  pendingFinish: null,
  moveDone: false,
  done: false,
  summary: null,
  error: null,
};

export type Action =
  /** `resume` is the run the server already holds for today, if any. */
  | { type: "START_RUN"; resume?: RunView | null }
  | { type: "ROUND_LOADED"; key: number; view: RunView }
  | { type: "LOAD_FAILED"; key: number; message: string }
  | { type: "RETRY_LOAD" }
  | { type: "SUBMIT"; key: number }
  | { type: "ANSWER_INCORRECT"; key: number; ambiguous: boolean; limit?: boolean }
  | { type: "REQUEST_FAILED"; key: number; silent?: boolean }
  | { type: "TIME_UP"; key: number }
  | { type: "SKIP"; key: number }
  | { type: "ROUND_ENDED"; key: number; result: RoundResult; score: number; done: boolean }
  | { type: "REVEAL_DONE"; key: number }
  | { type: "MOVE_DONE"; key: number }
  | { type: "CONTINUE"; key: number }
  | { type: "PARK_DONE"; key: number }
  | { type: "RESULTS_LOADED"; key: number; summary: ResultsResponse }
  | { type: "RESET" };

export function reducer(s: GameState, a: Action): GameState {
  switch (a.type) {
    case "START_RUN": {
      if (s.phase !== "INTRO" && s.phase !== "RESULTS") return s;
      const next: GameState = { ...initialState, phase: "STARTING_ROUND", key: s.key + 1 };
      const r = a.resume;
      if (!r) return next;
      // A finished run goes straight to parking; an unfinished one asks for its round.
      return { ...next, phase: r.done ? "FINAL_PARKING" : "STARTING_ROUND", runId: r.runId, results: r.results, score: r.score, done: r.done };
    }
    case "ROUND_LOADED": {
      if (s.phase !== "STARTING_ROUND" || a.key !== s.key) return s;
      const { runId, results, score, done, round } = a.view;
      return {
        ...s,
        // The last round can time out while the player is away, leaving nothing to ask.
        phase: done ? "FINAL_PARKING" : "QUESTION_ACTIVE",
        runId,
        results,
        score,
        done,
        round,
        incorrect: 0,
        hint: "none",
        pendingFinish: null,
        moveDone: false,
        error: null,
      };
    }
    case "LOAD_FAILED":
      if (s.phase !== "STARTING_ROUND" || a.key !== s.key) return s;
      return s.runId === null
        ? { ...initialState, key: s.key, error: a.message }
        : { ...s, error: a.message };
    case "RETRY_LOAD":
      return s.phase === "STARTING_ROUND" && s.error ? { ...s, error: null, key: s.key + 1 } : s;
    case "SUBMIT":
      if (s.phase !== "QUESTION_ACTIVE" || a.key !== s.key) return s;
      return { ...s, phase: "VALIDATING_ANSWER", hint: "none" };
    case "ANSWER_INCORRECT":
      if (s.phase !== "VALIDATING_ANSWER" || a.key !== s.key || s.pendingFinish) return s;
      return {
        ...s,
        phase: "QUESTION_ACTIVE",
        incorrect: s.incorrect + 1,
        hint: a.limit ? "limit" : a.ambiguous ? "ambiguous" : "incorrect",
      };
    case "REQUEST_FAILED":
      if (s.phase !== "VALIDATING_ANSWER" || a.key !== s.key) return s;
      return { ...s, phase: "QUESTION_ACTIVE", hint: a.silent ? "none" : "network", pendingFinish: null };
    case "TIME_UP":
      // Ignored while an answer is in flight: the server's timestamp decides that one.
      if (s.phase !== "QUESTION_ACTIVE" || a.key !== s.key) return s;
      return { ...s, phase: "VALIDATING_ANSWER", pendingFinish: "timeout" };
    case "SKIP":
      if (s.phase !== "QUESTION_ACTIVE" || a.key !== s.key) return s;
      return { ...s, phase: "VALIDATING_ANSWER", pendingFinish: "skip" };
    case "ROUND_ENDED":
      if (s.phase !== "VALIDATING_ANSWER" || a.key !== s.key) return s;
      return {
        ...s,
        phase: "ANSWER_REVEAL",
        results: [...s.results, a.result],
        score: a.score,
        done: a.done,
        pendingFinish: null,
        hint: "none",
      };
    case "REVEAL_DONE":
      if (s.phase !== "ANSWER_REVEAL" || a.key !== s.key) return s;
      return { ...s, phase: "VEHICLE_MOVEMENT", moveDone: false };
    case "MOVE_DONE":
      if (s.phase !== "VEHICLE_MOVEMENT" || a.key !== s.key) return s;
      return { ...s, moveDone: true };
    case "CONTINUE":
      if (s.phase !== "VEHICLE_MOVEMENT" || a.key !== s.key || !s.moveDone) return s;
      return s.done
        ? { ...s, phase: "FINAL_PARKING" }
        : { ...s, phase: "STARTING_ROUND", key: s.key + 1, error: null };
    case "PARK_DONE":
      if (s.phase !== "FINAL_PARKING" || a.key !== s.key) return s;
      return { ...s, phase: "RESULTS" };
    case "RESULTS_LOADED":
      if ((s.phase !== "FINAL_PARKING" && s.phase !== "RESULTS") || a.key !== s.key) return s;
      return { ...s, summary: a.summary };
    case "RESET":
      return { ...initialState, key: s.key + 1 };
  }
}
