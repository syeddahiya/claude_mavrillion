export type Tier =
  | "common"
  | "familiar"
  | "uncommon"
  | "rare"
  | "exceptional"
  | "mavrillion";

export interface Answer {
  /** Canonical answer ID: prevents alternate spellings being double-counted. */
  id: string;
  label: string;
  tier: Tier;
  aliases: string[];
}

export type Category =
  | "Campus buildings"
  | "Geography"
  | "History"
  | "Academics"
  | "Student life"
  | "Parking";

export type Outcome = "accepted" | "timeout" | "skip";

/** One finished round as the server records it. */
export interface RoundResult {
  index: number;
  outcome: Outcome;
  answerId: string | null;
  label: string | null;
  tier: Tier | null;
  points: number;
}

/** Round data that is safe to send before the run is complete. No answers. */
export interface PublicRound {
  index: number;
  total: number;
  category: Category;
  prompt: string;
  durationMs: number;
  /** Server clock (epoch ms) at which the round stops accepting answers. */
  deadlineAt: number;
  /** Server clock (epoch ms) when this response was produced, for offset estimation. */
  serverNow: number;
}

export interface RoundEnd {
  result: RoundResult;
  /** Authoritative cumulative score after this round. */
  score: number;
  done: boolean;
}

/** A run as the server holds it. */
export interface RunView {
  runId: string;
  results: RoundResult[];
  score: number;
  done: boolean;
  /** The open round, or null when none is running. */
  round: PublicRound | null;
}

export interface TodayResponse {
  /** Arlington calendar date. */
  date: string;
  /** False when no challenge was published for this date. */
  available: boolean;
  /** This browser's run for the date, if it has one. */
  run: RunView | null;
}

export type AnswerResponse =
  | ({ status: "accepted" } & RoundEnd)
  | ({ status: "expired" } & RoundEnd)
  | { status: "incorrect"; ambiguous: boolean; limit?: boolean };

export type FinishResponse = RoundEnd;

export interface ResultsResponse {
  runId: string;
  score: number;
  max: number;
  rounds: Array<
    RoundResult & {
      prompt: string;
      category: Category;
      /** The full answer bank. Present only for the developer (see lib/game/devkey.ts). */
      accepted?: Array<{ label: string; tier: Tier; points: number }>;
    }
  >;
}

export interface ApiError {
  error: string;
  code: "bad_request" | "invalid_run" | "invalid_state" | "too_early" | "not_complete" | "no_challenge";
}
