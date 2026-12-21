import "server-only";
import type { Question } from "@/lib/game/types";

/**
 * SAMPLE content for the vertical slice only. Tiers are placeholder guesses,
 * not calibrated or verified against evidence. Server-only: never imported
 * from client code.
 */
export const sampleQuestion: Question = {
  id: "sample-1",
  prompt: "Name a building on the UTA campus.",
  durationMs: 25_000,
  answers: [
    { id: "university-center", label: "University Center", tier: "common", aliases: ["UC", "the UC"] },
    { id: "central-library", label: "Central Library", tier: "common", aliases: ["Library", "UTA Library"] },
    { id: "texas-hall", label: "Texas Hall", tier: "familiar", aliases: [] },
    { id: "maverick-activities-center", label: "Maverick Activities Center", tier: "familiar", aliases: ["MAC", "Rec Center"] },
    { id: "college-park-center", label: "College Park Center", tier: "familiar", aliases: ["CPC"] },
    { id: "nedderman-hall", label: "Nedderman Hall", tier: "uncommon", aliases: ["Nedderman"] },
    { id: "science-hall", label: "Science Hall", tier: "uncommon", aliases: [] },
    { id: "davis-hall", label: "Davis Hall", tier: "uncommon", aliases: [] },
    { id: "pickard-hall", label: "Pickard Hall", tier: "rare", aliases: [] },
    { id: "preston-hall", label: "Preston Hall", tier: "rare", aliases: [] },
    { id: "carlisle-hall", label: "Carlisle Hall", tier: "rare", aliases: [] },
    { id: "trimble-hall", label: "Trimble Hall", tier: "exceptional", aliases: [] },
    { id: "ransom-hall", label: "Ransom Hall", tier: "exceptional", aliases: [] },
    { id: "woolf-hall", label: "Woolf Hall", tier: "mavrillion", aliases: [] },
  ],
};
