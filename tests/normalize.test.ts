import { describe, expect, it } from "vitest";
import { matchAnswer, normalize } from "@/lib/game/normalize";
import type { Answer } from "@/lib/game/types";

const answers: Answer[] = [
  { id: "uc", label: "University Center", tier: "common", aliases: ["UC"] },
  { id: "davis", label: "Davis Hall", tier: "uncommon", aliases: [] },
  { id: "davies", label: "Davies Hall", tier: "rare", aliases: [] },
  { id: "nedderman", label: "Nedderman Hall", tier: "uncommon", aliases: [] },
];

describe("normalize", () => {
  it("lowercases, strips punctuation, articles and diacritics", () => {
    expect(normalize("  The  Ünivérsity-Center!! ")).toBe("university center");
  });
});

describe("matchAnswer", () => {
  it("matches canonical labels and aliases", () => {
    expect(matchAnswer("university center", answers)?.id).toBe("uc");
    expect(matchAnswer("the UC", answers)?.id).toBe("uc");
  });
  it("tolerates small typos", () => {
    expect(matchAnswer("Nedderman Hal", answers)?.id).toBe("nedderman");
  });
  it("does not fuzzy-match very short text", () => {
    expect(matchAnswer("U", answers)).toBeNull();
    expect(matchAnswer("UD", answers)).toBeNull();
  });
  it("rejects ambiguous fuzzy matches instead of guessing", () => {
    expect(matchAnswer("Davie Hall", answers)).toBeNull();
  });
  it("rejects unknown and empty answers", () => {
    expect(matchAnswer("Eiffel Tower", answers)).toBeNull();
    expect(matchAnswer("   ", answers)).toBeNull();
  });
});
