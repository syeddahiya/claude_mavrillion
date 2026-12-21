// Deterministic Lot 49 world layout. Output: art/data/lot49.layout.json
// All coordinates are virtual pixels. Lot-layer objects use world x (parallax 1.0).
// Other layers store layer x; on screen: screenX = layerX - camera.x * parallax.
import { rng, hash2 } from "./raster.mjs";
import { REAR_MODEL_IDS, CAR_PAINTS } from "./sprites.mjs";
import { routeX as routeXFor, selectStall as selectStallFor } from "../preview/parking.mjs";

export const WORLD = {
  virtualHeight: 180,
  tile: 16,
  width: 3648,
  // vertical composition (y grows downward)
  y: {
    skyBottom: 100,
    farBase: 93,
    midBase: 97,
    treelineBase: 98,
    sidewalkTop: 96,
    curbBackTop: 104,
    stallTop: 108,
    stallBottom: 140,
    aisleTop: 140,
    laneWheelY: 165, // where the player's tyres touch the aisle
    aisleBottom: 172,
    curbFrontTop: 172,
    grassTop: 176,
    parkedCarBottom: 137,
  },
  stall: { firstX: 384, width: 32, depth: 32, count: 96 },
  camera: { leadFraction: 0.35, minX: 0 },
  spawnX: 120,
};
WORLD.route = {
  startX: WORLD.stall.firstX + WORLD.stall.width / 2,
  endX: WORLD.stall.firstX + WORLD.stall.width * (WORLD.stall.count - 0.5),
  maxScore: 700,
};

export const LAYERS = [
  { id: "sky", parallax: 0 },
  { id: "clouds", parallax: 0.05, driftPxPerSec: 3 },
  { id: "far", parallax: 0.15 },
  { id: "mid", parallax: 0.45 },
  { id: "treeline", parallax: 0.75 },
  { id: "lot", parallax: 1 },
  { id: "player", parallax: 1 },
  { id: "fore", parallax: 1.25 },
];

export const routeX = (score) => routeXFor(WORLD.route, score);

// Zones are defined by score so they stay aligned with the 0..700 scoring model.
export const ZONES = [
  { id: "crowded", scoreFrom: 0, scoreTo: 175, occupancy: 1, maxBlockedRun: 3, mood: "Packed rows near the entrance" },
  { id: "middle", scoreFrom: 175, scoreTo: 385, occupancy: 0.75, maxBlockedRun: 3, mood: "Gaps start to open up" },
  { id: "rare", scoreFrom: 385, scoreTo: 560, occupancy: 0.35, maxBlockedRun: 2, mood: "Visibly emptier, more trees" },
  { id: "exceptional", scoreFrom: 560, scoreTo: 665, occupancy: 0.2, maxBlockedRun: 1, mood: "Open shaded spaces" },
  { id: "final", scoreFrom: 665, scoreTo: 700.01, occupancy: 0, maxBlockedRun: 0, mood: "Front-row spaces facing SEIR across the bridge" },
];
const zoneForScore = (s) => ZONES.find((z) => s >= z.scoreFrom && s < z.scoreTo) ?? ZONES[ZONES.length - 1];
const scoreForX = (x) => ((x - WORLD.route.startX) / (WORLD.route.endX - WORLD.route.startX)) * WORLD.route.maxScore;

const ACCESSIBLE = new Set([0, 1, 46, 47]);

export function buildStalls(seed = 49) {
  const r = rng(seed);
  const { firstX, width, depth, count } = WORLD.stall;
  const paints = Object.keys(CAR_PAINTS);
  const stalls = [];
  for (let i = 0; i < count; i++) {
    const x = firstX + i * width;
    const cx = x + width / 2;
    const zone = zoneForScore(scoreForX(cx));
    const kind = ACCESSIBLE.has(i) ? "accessible" : "standard";
    const occupied = r() < (kind === "accessible" ? 0.5 : zone.occupancy);
    stalls.push({
      id: `L49-${String(i + 1).padStart(3, "0")}`,
      index: i,
      x, y: WORLD.y.stallTop, w: width, h: depth,
      cx,
      orientation: "nose-north", // cars face away from the camera; we see their rear
      kind, // "accessible" stalls are never assigned to the player
      zone: zone.id,
      occupied,
      car: null,
      _r: [r(), r(), r()],
    });
  }
  // Guarantee: no run of unavailable stalls longer than the zone allows.
  let run = [];
  const flush = () => {
    if (!run.length) return;
    const z = ZONES.find((zz) => zz.id === run[0].zone);
    if (run.length > z.maxBlockedRun) {
      // Free one standard stall per window of (maxBlockedRun + 1), at a seeded position, so
      // the gaps look natural but no blocked run exceeds the zone limit.
      const win = z.maxBlockedRun + 1;
      let last = -1;
      for (let k = 0; k < run.length; k++) {
        if (k - last < win) continue;
        const lo = last + 1, hi = Math.min(run.length - 1, last + win);
        const pickAt = Math.max(lo, hi - Math.floor(hash2(run[lo].index, 7, seed) * 2)); // late in the window -> denser rows
        const cand = [pickAt, ...Array.from({ length: hi - lo + 1 }, (_, j) => hi - j)].find((j) => run[j].kind === "standard");
        if (cand === undefined) break;
        run[cand].occupied = false;
        last = cand;
        k = cand;
      }
    }
    run = [];
  };
  for (const s of stalls) {
    const blocked = s.occupied || s.kind !== "standard";
    if (blocked && (run.length === 0 || run[0].zone === s.zone)) run.push(s);
    else { flush(); if (blocked) run.push(s); }
  }
  flush();
  for (const s of stalls) {
    if (s.occupied) {
      const [a, b] = s._r;
      s.car = { model: REAR_MODEL_IDS[Math.floor(a * REAR_MODEL_IDS.length)], paint: paints[Math.floor(b * paints.length)] };
    }
    delete s._r;
  }
  return stalls;
}

export const selectStall = (stalls, score) => selectStallFor(stalls, WORLD.route, score);

export function validate(stalls) {
  let worst = 0;
  for (let score = 0; score <= 700; score++) {
    const s = selectStall(stalls, score);
    if (!s) throw new Error(`no stall for score ${score}`);
    worst = Math.max(worst, Math.abs(s.cx - routeX(score)));
  }
  // Every car sprite (parked rear views are <= 26 px, player rear view 23 px) must fit in a stall
  // with clearance, so a parked player can never overlap a neighbour.
  if (WORLD.stall.width < 26 + 4) throw new Error("stall too narrow for widest car sprite");
  const ids = new Set(stalls.map((s) => s.id));
  if (ids.size !== stalls.length) throw new Error("duplicate stall ids");
  for (let i = 1; i < stalls.length; i++) if (stalls[i].x < stalls[i - 1].x + stalls[i - 1].w) throw new Error("stalls overlap");
  return { maxDistancePx: worst, maxDistancePoints: +(worst / ((WORLD.route.endX - WORLD.route.startX) / 700)).toFixed(1) };
}

/** Screen-centre a layer object when the car is at `carWorldX` on a 320-px-wide view. */
function layerXFor(carWorldX, parallax, spriteW, viewW = 320) {
  const camX = carWorldX - viewW * WORLD.camera.leadFraction;
  return Math.round(viewW / 2 + camX * parallax - spriteW / 2);
}

export function buildScenery(sizes) {
  const r = rng(1101);
  const Y = WORLD.y;
  const items = [];
  const add = (layer, sprite, x, bottomY, extra = {}) => items.push({ layer, sprite, x: Math.round(x), y: bottomY - sizes[sprite].h, ...extra });

  // sky + clouds
  add("sky", "sun", 40, 38, { screenFixed: true });
  [[20, 30, "cloud_l"], [150, 22, "cloud_s"], [240, 40, "cloud_m"], [380, 26, "cloud_l"], [520, 46, "cloud_s"], [610, 30, "cloud_m"]].forEach(([x, y, s]) => add("clouds", s, x, y));

  // mid-ground landmarks, placed by where the car is when they should be centred
  const mid = [["garage", 260], ["lab_block", 1150], ["brick_hall", 1950], ["lab_block", 2550], ["bridge", 3110], ["seir", 3470]];
  mid.forEach(([s, carX]) => add("mid", s, layerXFor(carX, 0.45, sizes[s].w), Y.midBase + (s === "bridge" ? 0 : 0)));

  // treeline: deterministic, denser in the later zones
  // Leave a clear sightline to SEIR across the bridge for the finale (world x > ~3150).
  for (let wx = 60; wx < 3150; ) {
    const late = wx > routeX(560);
    const pick = r();
    const s = late ? (pick < 0.6 ? "tree_live_oak" : pick < 0.85 ? "tree_elm" : "tree_crape") : pick < 0.35 ? "tree_live_oak" : pick < 0.7 ? "tree_elm" : "tree_crape";
    add("treeline", s, wx * 0.75, Y.treelineBase);
    wx += late ? 50 + r() * 40 : 90 + r() * 90;
  }

  // lot-layer props (world x)
  add("lot", "sign_lot49", 196, Y.curbBackTop + 2, { note: "Entrance monument" });
  add("lot", "sign_student", 300, Y.curbBackTop);
  add("lot", "sign_p", 352, Y.curbBackTop);
  for (let x = 480; x < WORLD.stall.firstX + WORLD.stall.width * WORLD.stall.count; x += 192) add("lot", "lamp_post", x - 7, Y.curbBackTop);
  [700, 1900, 3000].forEach((x) => add("lot", "trash_can", x, Y.curbBackTop));
  // end of the lot: landscaped island instead of more asphalt (the world visibly ends)
  const lotEnd = WORLD.stall.firstX + WORLD.stall.width * WORLD.stall.count;
  add("lot", "tree_live_oak", lotEnd + 60, WORLD.y.aisleBottom - 6, { note: "End-of-lot island" });
  add("lot", "shrub", lotEnd + 20, WORLD.y.stallBottom);
  add("lot", "tree_crape", lotEnd + 140, WORLD.y.stallBottom + 4);
  add("lot", "shrub", lotEnd + 110, WORLD.y.aisleBottom);
  // foreground shrubs along the front curb (sparse so they never hide the car)
  for (let x = 140; x < WORLD.width * 1.25; x += 260 + Math.round(r() * 120)) add("fore", "shrub", x, 182);
  return items;
}

export function buildLayout(sizes) {
  const stalls = buildStalls();
  const check = validate(stalls);
  const scenery = buildScenery(sizes);
  ACCESSIBLE.forEach((i) => scenery.push({ layer: "lot", sprite: "sign_accessible", x: stalls[i].cx - 7, y: WORLD.y.curbBackTop - sizes.sign_accessible.h }));
  return {
    $schema: "./lot49.layout.schema.md",
    version: 1,
    note: "Development challenge layout. Deterministic (seeded) and committed as data; occupancy never changes per player.",
    world: WORLD,
    layers: LAYERS,
    zones: ZONES.map((z) => ({ ...z, startX: Math.round(routeX(z.scoreFrom)), endX: Math.round(routeX(Math.min(700, z.scoreTo))) })),
    stalls,
    scenery,
    validation: check,
  };
}
