/**
 * The scene's single projection. Pure constants and functions (no Pixi), so
 * they are shared by the painters, the scene and the tests.
 *
 * World units: the scene is designed for a band 1000 units tall. One metre of
 * real-world size at the parking lot is UNITS_PER_METRE units, which makes a
 * 4.6 m sedan 180 units long (about 10% of a 16:9 desktop view).
 *
 * Near field (the lot, p = 1): an orthographic view from the south, pitched
 * 20° down. A point at height z and northward depth d (metres) lands at
 *   screenY = groundY - z·LOT_HEIGHT_K·U - d·LOT_DEPTH_K·U.
 * Every car, stall and kerb uses this same projection, so side-on, rear and
 * turning vehicles are all consistent.
 *
 * Far field (p < 1): perspective parallax. A layer with parallax factor p
 * scrolls at p × camera speed, its ground line sits at groundYAt(p), and
 * its objects are drawn at p × the lot's metres-to-units scale. Objects that
 * span depth (the pedestrian bridge) interpolate p per vertex, so they shear
 * correctly as the camera moves.
 */
export const VIRTUAL_H = 1000;
export const UNITS_PER_METRE = 39;
export const LOT_HEIGHT_K = 0.94; // cos 20°
export const LOT_DEPTH_K = 0.34; // sin 20°

/** Back sidewalk of Lot 49 (north edge of the lot), where far-field p = 1 begins. */
export const LOT_BACK_Y = 618;
export const BACK_CURB_Y = 646;
export const STALL_TOP_Y = 652;
export const STALL_BOTTOM_Y = 726;
/** Ground y of the centre line of the player's travel lane. */
export const LANE_CENTER_Y = 792;
/** South edge of the aisle, where the near (decorative) stall row begins. */
export const AISLE_SOUTH_Y = 862;
export const NEAR_STALL_BOTTOM_Y = 936;
export const FRONT_CURB_Y = 940;

/** Ground y for a far-field parallax factor (1 = lot back edge). */
export const HORIZON_Y = 499;
export function groundYAt(p: number): number {
  return HORIZON_Y + (LOT_BACK_Y - HORIZON_Y) * p;
}
/** World units per metre of height for an object at parallax p. */
export function unitsPerMetreAt(p: number): number {
  return p * UNITS_PER_METRE * LOT_HEIGHT_K;
}

/** Parallax factors (depth order, far to near). */
export const P = {
  clouds: 0.04,
  far: 0.12,
  treesFar: 0.2,
  landmarks: 0.3,
  mitchell: 0.42,
  pond: 0.62,
  lot: 1,
  fore: 1.22,
} as const;

/** Perspective-correct interpolation of the parallax factor along a span from pNear to pFar. */
export function lerpParallax(pNear: number, pFar: number, t: number): number {
  return 1 / ((1 - t) / pNear + t / pFar);
}

/**
 * Screen x of a world x at parallax p, for a camera whose view centre is at
 * world x `camX`, with the view centre at screen x `cx` (all in world units).
 */
export function screenX(worldX: number, p: number, camX: number, cx: number): number {
  return cx + (worldX - camX) * p;
}

/** Orthographic lot projection for 3D points given in metres. */
export function projectLot(x: number, d: number, z: number): [number, number] {
  return [x * UNITS_PER_METRE, -(z * LOT_HEIGHT_K + d * LOT_DEPTH_K) * UNITS_PER_METRE];
}

/**
 * Direction toward the sun (x east, d north, z up), shared by all shading and shadows.
 * South-facing facades are sunlit; shadows fall up-screen and to the right.
 */
export const SUN = (() => {
  const v = [-0.5, -0.42, 0.76]; // afternoon sun, behind the viewer's left shoulder
  const l = Math.hypot(v[0], v[1], v[2]);
  return v.map((c) => c / l) as [number, number, number];
})();
