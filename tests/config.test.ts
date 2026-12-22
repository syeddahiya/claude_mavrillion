import { describe, expect, it } from "vitest";
import { MAX_SCORE, ROUNDS, TIER_POINTS, pointsForTier, progressFraction } from "@/lib/game/config";

describe("scoring config", () => {
  it("uses the spec tier values and a 700 maximum", () => {
    expect(TIER_POINTS).toEqual({
      common: 10, familiar: 25, uncommon: 45, rare: 70, exceptional: 90, mavrillion: 100,
    });
    expect(MAX_SCORE).toBe(700);
    expect(ROUNDS).toBe(7);
    expect(pointsForTier("mavrillion") * ROUNDS).toBe(MAX_SCORE);
  });
  it("maps score to a clamped fraction", () => {
    expect(progressFraction(0)).toBe(0);
    expect(progressFraction(350)).toBe(0.5);
    expect(progressFraction(9999)).toBe(1);
  });
});
