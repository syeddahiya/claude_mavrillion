import { describe, expect, it } from "vitest";
import { MAX_SCORE, ROUNDS, TIER_POINTS, pointsForTier, progressFraction } from "@/lib/game/config";
import { normalize } from "@/lib/game/normalize";
import { devChallenge } from "@/data/challenge";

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

describe("dev challenge content", () => {
  it("has seven unique questions with unique canonical ids and multiple top-tier answers allowed", () => {
    expect(devChallenge).toHaveLength(7);
    expect(new Set(devChallenge.map((q) => q.id)).size).toBe(7);
    for (const q of devChallenge) {
      const ids = q.answers.map((a) => a.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(q.answers.some((a) => a.tier === "mavrillion")).toBe(true);
    }
    expect(devChallenge.filter((q) => q.answers.filter((a) => a.tier === "mavrillion").length > 1).length)
      .toBeGreaterThan(0);
  });
  it("has no alias that collides with a different answer", () => {
    for (const q of devChallenge) {
      const seen = new Map<string, string>();
      for (const a of q.answers) {
        for (const f of [a.label, ...a.aliases]) {
          const n = normalize(f);
          expect(seen.get(n) ?? a.id).toBe(a.id);
          seen.set(n, a.id);
        }
      }
    }
  });
});
