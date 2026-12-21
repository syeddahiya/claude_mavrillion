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

export interface Question {
  id: string;
  prompt: string;
  durationMs: number;
  answers: Answer[];
}

/** Response to POST /api/start. Never includes the answer bank. */
export interface StartResponse {
  token: string;
  prompt: string;
  durationMs: number;
}

export type AnswerResponse =
  | { status: "accepted"; answerId: string; label: string; tier: Tier; points: number }
  | { status: "incorrect" }
  | { status: "expired" };
