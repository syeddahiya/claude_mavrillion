import { describe, expect, it } from "vitest";
import { matchAnswer, normalize, resolveAnswer } from "@/lib/game/normalize";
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

describe("fuzzy guards", () => {
  const lots: Answer[] = [
    { id: "lot-49", label: "Lot 49", tier: "uncommon", aliases: [] },
    { id: "lot-48", label: "Lot 48", tier: "mavrillion", aliases: [] },
    { id: "texas-hall", label: "Texas Hall", tier: "familiar", aliases: [] },
  ];
  it("never changes digits through fuzzy matching", () => {
    expect(matchAnswer("Lot 49", lots)?.id).toBe("lot-49");
    expect(matchAnswer("Lot 4", lots)).toBeNull();
    expect(matchAnswer("Lot 59", lots)).toBeNull();
  });
  it("requires the same first letter and rejects unrelated near-length text", () => {
    expect(matchAnswer("Texas Hal", lots)?.id).toBe("texas-hall");
    expect(matchAnswer("Lexas Hall", lots)).toBeNull();
    expect(matchAnswer("Taxes Hill", lots)).toBeNull();
  });
  it("reports ambiguity distinctly", () => {
    expect(resolveAnswer("Davie Hall", answers).kind).toBe("ambiguous");
    expect(resolveAnswer("Eiffel Tower", answers).kind).toBe("none");
  });
});
