import type { Tier } from "./types";

/** Original point tiers from spec section 3 (tunable before launch). */
export const TIER_POINTS: Record<Tier, number> = {
  common: 10,
  familiar: 25,
  uncommon: 45,
  rare: 70,
  exceptional: 90,
  mavrillion: 100,
};

export const MAX_POINTS_PER_ROUND = 100;
/** The vertical slice has a single round; the full game will use 7. */
export const ROUNDS = 1;

export function pointsForTier(tier: Tier): number {
  return TIER_POINTS[tier];
}

/** Fraction (0..1) of the designed route covered for a cumulative score. */
export function routeFraction(totalPoints: number): number {
  return Math.min(1, Math.max(0, totalPoints / (MAX_POINTS_PER_ROUND * ROUNDS)));
}
