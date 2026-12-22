import { MAX_SCORE } from "@/lib/game/config";
import { UNITS_PER_METRE } from "./projection";

/**
 * Pure world layout (no Pixi): the finite lot, its parking slots, the
 * scenery positions and the score -> position mapping. All coordinates are
 * world units at the lot (parallax 1); x grows to the right (east) and 0 is
 * the player's starting position just inside Lot 49.
 *
 * Journey scale: the 0-700 point range maps to 0-700 fictional "game metres"
 * (not surveyed campus distance). One game metre = UNITS_PER_GAME_METRE world
 * units, so a 10-point answer drives 350 units and a 100-point answer 3500.
 */
export const UNITS_PER_GAME_METRE = 35;
export const ROUTE_LENGTH = MAX_SCORE * UNITS_PER_GAME_METRE; // 24 500 units, ~14 desktop views
/** Lot geometry from real-world sizes: 2.7 m stalls. */
export const SLOT_PITCH = Math.round(2.7 * UNITS_PER_METRE); // 105
export const SLOT_WIDTH = SLOT_PITCH;
/** Widest parked vehicle body (a 1.95 m pickup) in world units. */
export const CAR_WIDTH = Math.round(1.95 * UNITS_PER_METRE); // 76
export const FIRST_SLOT_X = -1260;
/** Where the lot (and the drivable world) begins and ends. */
export const WORLD_START_X = -1900;
export const WORLD_END_X = ROUTE_LENGTH + 2400;
/** Slots extend past the route end so a 700 score still has free spaces ahead. */
export const SLOT_COUNT = Math.ceil((ROUTE_LENGTH + 1500 - FIRST_SLOT_X) / SLOT_PITCH) + 1;
/** Every Nth slot is never occupied, so a free space exists within a few slots of anywhere. */
export const FREE_EVERY = 7;
/** Every Nth slot (offset) is a landscaped island instead of a stall. */
export const ISLAND_EVERY = 14;

export type SlotKind = "standard" | "island";

export interface ParkingSlot {
  id: number;
  /** Centre x. */
  x: number;
  width: number;
  kind: SlotKind;
  occupied: boolean;
  /** Premium stall under a shade tree (end of the lot). */
  shaded: boolean;
  /** Parked vehicle (only when occupied and kind is standard). */
  car: { model: number; paint: number; reverse: boolean } | null;
}

/** Deterministic integer hash -> [0,1). Same layout for every player. */
export function hash01(n: number): number {
  let h = (n + 0x9e3779b9) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Progression zones by journey fraction: crowded -> quieter -> open -> premium shade. */
export const ZONES = [
  { id: "crowded", from: 0, to: 0.22, label: "The usual hunt" },
  { id: "busy", from: 0.22, to: 0.45, label: "Gaps opening up" },
  { id: "quiet", from: 0.45, to: 0.7, label: "Quieter rows" },
  { id: "open", from: 0.7, to: 0.88, label: "Wide open" },
  { id: "premium", from: 0.88, to: 1.01, label: "Shaded front row" },
] as const;

/** Probability a slot is occupied: crowded at the entrance, open near the end. */
export function occupancyAt(x: number): number {
  const t = Math.min(1, Math.max(0, x / ROUTE_LENGTH));
  if (x < 0) return 0.97;
  const s = t * t * (3 - 2 * t);
  return 0.95 - 0.88 * s;
}

/** Premium shade trees stand on islands in the last stretch of the lot. */
export function isShadedX(x: number): boolean {
  return x > ROUTE_LENGTH * 0.88;
}

export function buildSlots(): ParkingSlot[] {
  return Array.from({ length: SLOT_COUNT }, (_, id) => {
    const x = FIRST_SLOT_X + id * SLOT_PITCH;
    // Regular landscaped islands, plus shade-tree islands every 4th stall in the premium stretch.
    const island = id % ISLAND_EVERY === 5 || (isShadedX(x) && id % 4 === 1 && x < ROUTE_LENGTH + 1200);
    const forcedFree = !island && (id % FREE_EVERY === FREE_EVERY - 1 || x > ROUTE_LENGTH + 100);
    // `occupied` means a vehicle is parked there; islands are never occupied but never assignable.
    const occupied = !island && !forcedFree && hash01(id) < occupancyAt(x);
    return {
      id,
      x,
      width: SLOT_WIDTH,
      kind: island ? ("island" as const) : ("standard" as const),
      occupied,
      shaded: isShadedX(x),
      car:
        occupied
          ? {
              model: Math.floor(hash01(id + 1000) * 1000),
              paint: Math.floor(hash01(id + 2000) * 1000),
              reverse: hash01(id + 3000) < 0.12,
            }
          : null,
    };
  });
}

/** World x the car reaches for a cumulative score (0 -> start, 700 -> ROUTE_LENGTH). */
export function scoreToWorldX(score: number): number {
  return (Math.min(MAX_SCORE, Math.max(0, score)) / MAX_SCORE) * ROUTE_LENGTH;
}

/** Game metres travelled for a world x (what the distance indicator shows). */
export function worldXToMetres(x: number): number {
  return Math.min(MAX_SCORE, Math.max(0, x / UNITS_PER_GAME_METRE));
}

/**
 * Pick the final parking slot: the nearest unoccupied standard slot at or
 * ahead of the earned position (the car only drives forward); if none is
 * ahead, the nearest free slot behind. FALLBACK: if the layout had no free
 * slot at all, return a synthetic free "overflow bay" one pitch beyond the
 * last slot, so parking is always valid. Ties resolve to the lower slot id.
 */
export function chooseParkingSlot(slots: ParkingSlot[], earnedX: number): ParkingSlot {
  const free = slots.filter((s) => !s.occupied && s.kind === "standard");
  const ahead = free.filter((s) => s.x >= earnedX - 1e-6);
  const pool = ahead.length ? ahead : free;
  if (pool.length) {
    return pool.reduce((best, s) => (Math.abs(s.x - earnedX) < Math.abs(best.x - earnedX) ? s : best));
  }
  const last = slots[slots.length - 1];
  return {
    id: last ? last.id + 1 : 0,
    x: (last ? last.x : FIRST_SLOT_X) + SLOT_PITCH,
    width: SLOT_WIDTH,
    kind: "standard",
    occupied: false,
    shaded: false,
    car: null,
  };
}

/** Horizontal extent a car occupies when parked in a slot (centred). */
export function parkedCarBounds(slot: ParkingSlot): { left: number; right: number } {
  return { left: slot.x - CAR_WIDTH / 2, right: slot.x + CAR_WIDTH / 2 };
}

/** Describe the quality of a parking outcome for the results line. */
export function parkingQuality(slot: ParkingSlot): string {
  const t = slot.x / ROUTE_LENGTH;
  const z = ZONES.find((z) => t >= z.from && t < z.to) ?? ZONES[ZONES.length - 1];
  return slot.x < 0 ? ZONES[0].label : z.label;
}

/**
 * Scenery anchors in world x (lot coordinates). Far-field objects are placed
 * by the world x at which they line up with the lot; see projection.ts.
 * Order follows the real campus seen while driving east through Lot 49 with
 * the camera looking north across Mitchell Street (docs/art/geography.md).
 */
export const SCENERY = {
  /** Lot 49 monument sign near the entrance. */
  entranceSign: -1500,
  /** Pedestrian bridge from Lot 49's north sidewalk over Mitchell St to SEIR. */
  bridge: 805,
  // Campus landmarks after SEIR and the Life Science Building, roughly west to east
  // (world x of each building's left edge; ~135 m to ~660 m of the journey).
  // See docs/3B-GEOGRAPHY.md for the real locations and the adaptations.
  /** School of Social Work and SMART Hospital, on the health sciences quad beside SEIR. */
  socialWork: 4733,
  /** Central Library and the Library Mall, the heart of campus. */
  library: 7167,
  /** University Center (student union). */
  universityCenter: 9833,
  /** Nedderman Hall (engineering) with its Hall of Flags atrium. */
  nedderman: 12067,
  /** Engineering Research Building. */
  erb: 14367,
  /** Maverick Activities Center, the campus gym. */
  activitiesCenter: 16667,
  /** Kalpana Chawla Hall, a residence hall. */
  residenceHall: 19733,
  /** College Park Center arena: the backdrop for the final, premium parking. */
  arena: 23167,
} as const;
