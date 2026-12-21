import { MAX_SCORE } from "@/lib/game/config";

/**
 * Pure world layout (no Pixi): the finite lot, its parking slots and the
 * score -> position mapping. All coordinates are world pixels; x grows to the
 * right and 0 is the Lot 49 entrance.
 */
export const ROUTE_LENGTH = 2800; // world x that a perfect 700 maps to
export const SLOT_PITCH = 48; // distance between slot centres
export const SLOT_WIDTH = 44; // painted stall width
export const SLOT_DEPTH = 28;
export const CAR_WIDTH = 36; // body width of every car sprite
export const CAR_HEIGHT = 20; // roof to wheel bottom
export const SLOT_TOP_Y = 112; // top edge of every stall
export const LANE_Y = 158; // car feet sit below the stall bottoms (112 + 28 = 140)
export const FIRST_SLOT_X = 96;
/** Slots extend past the route end so a 700 score still has free spaces ahead. */
export const SLOT_COUNT = Math.ceil((ROUTE_LENGTH + 240 - FIRST_SLOT_X) / SLOT_PITCH) + 1;
/** Every Nth slot is always free, so a free space exists within a few slots of anywhere. */
export const FREE_EVERY = 6;

export interface ParkingSlot {
  id: number;
  /** Centre x. */
  x: number;
  /** Top y of the stall. */
  y: number;
  width: number;
  depth: number;
  orientation: "perpendicular";
  occupied: boolean;
  /** Colour of the parked placeholder car (unused if free). */
  color: number;
}

const CAR_COLORS = [0xd84a4a, 0x4a7fd8, 0xe8c547, 0xf2f2f2, 0x6b4ad8, 0x3a9d6b, 0x8d939c];

/** Deterministic integer hash -> [0,1). Same layout for every player. */
function hash01(n: number): number {
  let h = (n + 0x9e3779b9) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Probability a slot is occupied: crowded at the entrance, open near the end. */
export function occupancyAt(x: number): number {
  const t = Math.min(1, Math.max(0, x / ROUTE_LENGTH));
  const s = t * t * (3 - 2 * t);
  return 0.92 - 0.8 * s;
}

export function buildSlots(): ParkingSlot[] {
  return Array.from({ length: SLOT_COUNT }, (_, id) => {
    const x = FIRST_SLOT_X + id * SLOT_PITCH;
    const forcedFree = id % FREE_EVERY === FREE_EVERY - 1 || x > ROUTE_LENGTH + 100;
    const occupied = !forcedFree && hash01(id) < occupancyAt(x);
    return {
      id,
      x,
      y: SLOT_TOP_Y,
      width: SLOT_WIDTH,
      depth: SLOT_DEPTH,
      orientation: "perpendicular" as const,
      occupied,
      color: CAR_COLORS[Math.floor(hash01(id + 1000) * CAR_COLORS.length)],
    };
  });
}

/** World x the car reaches for a cumulative score (0 -> entrance, 700 -> ROUTE_LENGTH). */
export function scoreToWorldX(score: number): number {
  return (Math.min(MAX_SCORE, Math.max(0, score)) / MAX_SCORE) * ROUTE_LENGTH;
}

/**
 * Pick the final parking slot: the nearest unoccupied slot at or ahead of the
 * earned position (the car only drives forward); if none is ahead, the nearest
 * free slot behind. FALLBACK: if the layout had no free slot at all, return a
 * synthetic free "overflow bay" one pitch beyond the last slot, so parking is
 * always valid. Ties resolve to the lower slot id.
 */
export function chooseParkingSlot(slots: ParkingSlot[], earnedX: number): ParkingSlot {
  const free = slots.filter((s) => !s.occupied);
  const ahead = free.filter((s) => s.x >= earnedX - 1e-6);
  const pool = ahead.length ? ahead : free;
  if (pool.length) {
    return pool.reduce((best, s) =>
      Math.abs(s.x - earnedX) < Math.abs(best.x - earnedX) ? s : best,
    );
  }
  const last = slots[slots.length - 1];
  return {
    id: last ? last.id + 1 : 0,
    x: (last ? last.x : FIRST_SLOT_X) + SLOT_PITCH,
    y: SLOT_TOP_Y,
    width: SLOT_WIDTH,
    depth: SLOT_DEPTH,
    orientation: "perpendicular",
    occupied: false,
    color: 0,
  };
}

/** Horizontal extent a car occupies when parked in a slot (centred). */
export function parkedCarBounds(slot: ParkingSlot): { left: number; right: number } {
  return { left: slot.x - CAR_WIDTH / 2, right: slot.x + CAR_WIDTH / 2 };
}
