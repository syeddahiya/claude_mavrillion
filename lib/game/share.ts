import type { Tier } from "./types";

const SQUARE: Record<Tier | "none", string> = {
  none: "⬛",
  common: "⬜",
  familiar: "🟨",
  uncommon: "🟧",
  rare: "🟥",
  exceptional: "🟪",
  mavrillion: "🟦",
};

/** Spoiler-light: score and one coloured square per round, never any answer text. */
export function shareText(
  rounds: Array<{ tier: Tier | null }>,
  score: number,
  max: number,
  url: string,
): string {
  return `Mavrillion (dev) ${score}/${max}\n${rounds.map((r) => SQUARE[r.tier ?? "none"]).join("")}\n${url}`;
}
