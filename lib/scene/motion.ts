/**
 * Pure motion maths for the player's car and the camera (no Pixi), so the
 * timing and parking geometry are unit-tested.
 *
 * Coordinates: x in world units (east), d in metres north of the lane centre
 * line, yaw in radians (0 = east, π/2 = north, nose into the stall).
 */
import { LANE_CENTER_Y, LOT_DEPTH_K, STALL_BOTTOM_Y, STALL_TOP_Y, UNITS_PER_METRE as U } from "./projection";

/** Seconds to drive `distance` world units. Longer drives take longer, but sub-linearly. */
export function driveDuration(distance: number, reduceMotion = false): number {
  if (distance <= 0.5) return 0;
  if (reduceMotion) return 0.35;
  return Math.min(5.2, 0.55 + 1.05 * Math.sqrt(distance / 350));
}

/**
 * Position fraction for normalised time t: smooth acceleration, a cruise, then
 * a natural deceleration (quintic smootherstep, C2 continuous).
 */
export function driveEase(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x * x * x * (x * (x * 6 - 15) + 10);
}
/** Derivative of driveEase (velocity profile shape, peak 1.875 at t = 0.5). */
export function driveEaseVel(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return 30 * x * x * (x - 1) * (x - 1);
}

/** Frame-rate-independent exponential smoothing factor for a time constant (seconds). */
export function smoothing(dt: number, tau: number): number {
  return 1 - Math.exp(-dt / Math.max(1e-4, tau));
}

/** Metres north of the lane centre for a ground y in the lot. */
export function yToDepth(y: number): number {
  return (LANE_CENTER_Y - y) / (LOT_DEPTH_K * U);
}
export function depthToY(d: number): number {
  return LANE_CENTER_Y - d * LOT_DEPTH_K * U;
}

export const STALL_FRONT_D = yToDepth(STALL_BOTTOM_Y); // ~5 m north of the lane centre
export const STALL_CENTER_D = yToDepth((STALL_TOP_Y + STALL_BOTTOM_Y) / 2);

export interface Pose {
  x: number;
  d: number;
  yaw: number;
}

/** How far before the stall (world units) the turn begins. */
export const TURN_LEAD = 3.4 * U;
/** Shortest usable turn-in (the final slot is chosen at least this far ahead of the car). */
export const MIN_TURN_LEAD = 2.2 * U;

function bezier(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
}
function bezierD(p0: number, p1: number, p2: number, p3: number, t: number) {
  const u = 1 - t;
  return 3 * u * u * (p1 - p0) + 6 * u * t * (p2 - p1) + 3 * t * t * (p3 - p2);
}

/**
 * Parking path into a nose-in stall centred at slotX, for t in 0..1.
 * 0..0.72: a cubic turn from heading east in the lane to heading north,
 * finishing square to the stall before the nose crosses the stall line;
 * 0.72..1: a straight pull-in to the stall centre.
 */
export function parkingPose(slotX: number, t: number, lead = TURN_LEAD): Pose {
  const turnEnd = 0.72;
  const alignD = STALL_FRONT_D - 2.45; // car centre when square, nose just short of the line
  if (t <= turnEnd) {
    const s = t / turnEnd;
    const x0 = slotX - lead;
    const x = bezier(x0, slotX - lead * 0.35, slotX, slotX, s);
    const d = bezier(0, 0, alignD * 0.45, alignD, s);
    const dx = bezierD(x0, slotX - lead * 0.35, slotX, slotX, s);
    const dd = bezierD(0, 0, alignD * 0.45, alignD, s) * U; // metres -> units for heading
    const yaw = s >= 1 ? Math.PI / 2 : Math.atan2(dd, dx);
    return { x, d, yaw: Math.min(Math.PI / 2, Math.max(0, yaw)) };
  }
  const s = (t - turnEnd) / (1 - turnEnd);
  const e = 1 - (1 - s) * (1 - s);
  return { x: slotX, d: alignD + (STALL_CENTER_D - alignD) * e, yaw: Math.PI / 2 };
}

/** Footprint corners (x units, d metres) of a car of given length/width (metres) at a pose. */
export function carCorners(p: Pose, lengthM: number, widthM: number): Array<[number, number]> {
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const hl = lengthM / 2;
  const hw = widthM / 2;
  return ([
    [hl, hw],
    [hl, -hw],
    [-hl, -hw],
    [-hl, hw],
  ] as Array<[number, number]>).map(([lx, ly]) => [p.x + (lx * c - ly * s) * U, p.d + (lx * s + ly * c)]);
}

/** Camera: where the view centre should be for a car x and visible width. */
export function cameraTarget(carX: number, viewW: number, leadFraction: number): number {
  // Car sits at leadFraction of the screen width; the rest of the view looks ahead.
  return carX + viewW * (0.5 - leadFraction);
}
