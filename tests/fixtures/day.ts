import type { Day } from "@/lib/content/format";

const names = ["Alpha", "Bravo", "Charlie", "Delta", "Echo"];
const tiers = ["common", "familiar", "uncommon", "rare", "mavrillion"] as const;

/** A valid, made-up, approved day. A fresh object on every call, so tests can change it. */
export function day(date: string): Day {
  return {
    date,
    questions: Array.from({ length: 7 }, (_, i) => ({
      id: `question-${i}`,
      category: "History" as const,
      prompt: `Test prompt ${i}`,
      source: "test",
      approvedOn: "2026-12-22",
      answers: names.map((label, j) => ({ id: `a${j}`, label, tier: tiers[j], aliases: [] as string[] })),
    })),
  };
}
