import type { Tier } from "./types";

/**
 * The single scoring/timing configuration, imported by both server and client
 * so they cannot disagree. Tier values are provisional (spec section 3).
 */
export const TIER_POINTS: Record<Tier, number> = {
  common: 10,
  familiar: 25,
  uncommon: 45,
  rare: 70,
  exceptional: 90,
  mavrillion: 100,
};

export const TIER_LABEL: Record<Tier, string> = {
  common: "Common",
  familiar: "Familiar",
  uncommon: "Uncommon",
  rare: "Rare",
  exceptional: "Exceptional",
  mavrillion: "Mavrillion",
};

export const ROUNDS = 7;
export const ROUND_MS = 25_000;
export const MAX_POINTS_PER_ROUND = 100;
export const MAX_SCORE = MAX_POINTS_PER_ROUND * ROUNDS; // 700

/**
 * Deadline boundary: an answer whose server receive time is <= deadlineAt + GRACE_MS
 * is judged on its merits; later ones are expired. The grace only absorbs network
 * latency. The visible countdown always reaches zero at deadlineAt.
 */
export const GRACE_MS = 1_500;
/** A client "timeout" request is accepted up to this long before the deadline (clock skew). */
export const EARLY_TOLERANCE_MS = 400;
export const MAX_ANSWER_LENGTH = 100;
/** Rejected guesses allowed in one round, to stop scripted guessing. */
export const MAX_ATTEMPTS = 30;

export function pointsForTier(tier: Tier): number {
  return TIER_POINTS[tier];
}

/** Fraction (0..1) of the finite route covered by a cumulative score. */
export function progressFraction(score: number): number {
  return Math.min(1, Math.max(0, score / MAX_SCORE));
}
