import { describe, expect, it } from "vitest";
import { TIER_POINTS, pointsForTier, routeFraction } from "@/lib/game/scoring";

describe("scoring", () => {
  it("uses the spec tier values", () => {
    expect(TIER_POINTS).toEqual({
      common: 10,
      familiar: 25,
      uncommon: 45,
      rare: 70,
      exceptional: 90,
      mavrillion: 100,
    });
    expect(pointsForTier("mavrillion")).toBe(100);
  });
  it("maps points to a clamped route fraction", () => {
    expect(routeFraction(0)).toBe(0);
    expect(routeFraction(45)).toBeCloseTo(0.45);
    expect(routeFraction(500)).toBe(1);
  });
});
