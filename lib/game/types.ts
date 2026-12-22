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

export interface Question {
  id: string;
  category: Category;
  prompt: string;
  answers: Answer[];
  /** Whether the answer list was checked against a cited public source. See docs/CONTENT.md. */
  evidence: "verified" | "needs-check";
}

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
  token: string;
  result: RoundResult;
  /** Authoritative cumulative score after this round. */
  score: number;
  done: boolean;
}

export type BeginResponse = { token: string; runId: string; round: PublicRound };

export type AnswerResponse =
  | ({ status: "accepted" } & RoundEnd)
  | ({ status: "expired" } & RoundEnd)
  | { status: "incorrect"; ambiguous: boolean };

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
  code: "bad_request" | "invalid_token" | "invalid_state" | "too_early" | "not_complete";
}
