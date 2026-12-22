import { describe, expect, it } from "vitest";
import { MAX_SCORE, TIER_POINTS } from "@/lib/game/config";
import {
  MIN_TURN_LEAD, STALL_CENTER_D, STALL_FRONT_D, TURN_LEAD, cameraTarget, carCorners, driveDuration, driveEase,
  driveEaseVel, parkingPose, smoothing,
} from "@/lib/scene/motion";
import { carDims } from "@/lib/scene/art/car3d";
import {
  CAR_WIDTH, ROUTE_LENGTH, SLOT_WIDTH, UNITS_PER_GAME_METRE, buildSlots, chooseParkingSlot, scoreToWorldX, worldXToMetres,
} from "@/lib/scene/world";

describe("drive timing", () => {
  const d10 = TIER_POINTS.common * UNITS_PER_GAME_METRE;
  const d100 = TIER_POINTS.mavrillion * UNITS_PER_GAME_METRE;
  it("a 100-point answer travels ten times the distance of a 10-point answer", () => {
    expect(scoreToWorldX(100) - scoreToWorldX(0)).toBeCloseTo(10 * (scoreToWorldX(10) - scoreToWorldX(0)));
    expect(d100 / d10).toBe(10);
  });
  it("longer drives take visibly longer, but stay short enough to respect the player's time", () => {
    const t10 = driveDuration(d10);
    const t100 = driveDuration(d100);
    expect(t10).toBeGreaterThan(1.2);
    expect(t10).toBeLessThan(2.2);
    expect(t100).toBeGreaterThan(2 * t10);
    expect(t100).toBeLessThan(5.3);
    // Peak speed rises with distance (the reward feels faster as well as longer).
    expect((d100 / t100) * 1.875).toBeGreaterThan(3 * (d10 / t10) * 1.875);
  });
  it("eases in and out smoothly and monotonically", () => {
    expect(driveEase(0)).toBe(0);
    expect(driveEase(1)).toBe(1);
    let prev = -1;
    for (let i = 0; i <= 100; i++) {
      const v = driveEase(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(driveEaseVel(0)).toBe(0);
    expect(driveEaseVel(1)).toBe(0);
  });
  it("reduced motion uses a short fixed drive", () => {
    expect(driveDuration(d100, true)).toBeLessThan(0.5);
    expect(driveDuration(0)).toBe(0);
  });
  it("frame-rate independent smoothing composes over split steps", () => {
    const one = smoothing(0.032, 0.2);
    const two = 1 - (1 - smoothing(0.016, 0.2)) ** 2;
    expect(one).toBeCloseTo(two, 10);
  });
});

describe("distance readout", () => {
  it("maps world x to 0-700 game metres, 1 m per point", () => {
    expect(worldXToMetres(0)).toBe(0);
    expect(worldXToMetres(ROUTE_LENGTH)).toBe(MAX_SCORE);
    expect(worldXToMetres(scoreToWorldX(345))).toBeCloseTo(345);
    expect(worldXToMetres(-50)).toBe(0);
  });
});

describe("camera", () => {
  it("keeps the car at the lead fraction of the view", () => {
    expect(cameraTarget(1000, 1800, 0.3) - 1800 / 2 + 1800 * 0.3).toBeCloseTo(1000);
  });
});

describe("parking manoeuvre", () => {
  const slots = buildSlots();
  const { length, width } = carDims("hatch");
  it("ends square in the stall centre", () => {
    const p = parkingPose(5000, 1);
    expect(p.x).toBe(5000);
    expect(p.yaw).toBeCloseTo(Math.PI / 2);
    expect(p.d).toBeCloseTo(STALL_CENTER_D);
  });
  it("never crosses into a neighbouring stall or onto a parked car, for every score", () => {
    for (let score = 0; score <= MAX_SCORE; score++) {
      const earned = scoreToWorldX(score);
      const slot = chooseParkingSlot(slots, earned + MIN_TURN_LEAD);
      expect(slot.occupied).toBe(false);
      expect(slot.kind).toBe("standard");
      // Never reverses: the stall is ahead of the earned position by at least the minimum turn-in.
      expect(slot.x - earned).toBeGreaterThanOrEqual(MIN_TURN_LEAD - 1e-6);
      const lead = Math.min(TURN_LEAD, slot.x - earned);
      for (let i = 0; i <= 60; i++) {
        const pose = parkingPose(slot.x, i / 60, lead);
        for (const [x, d] of carCorners(pose, length, width)) {
          if (d > STALL_FRONT_D) {
            expect(x).toBeGreaterThanOrEqual(slot.x - SLOT_WIDTH / 2);
            expect(x).toBeLessThanOrEqual(slot.x + SLOT_WIDTH / 2);
          }
        }
      }
      // Final footprint is clear of the neighbouring parked cars.
      const final = carCorners(parkingPose(slot.x, 1, lead), length, width).map(([x]) => x);
      for (const o of slots.filter((s) => s.occupied && Math.abs(s.x - slot.x) < 3 * SLOT_WIDTH)) {
        const l = o.x - CAR_WIDTH / 2;
        const r = o.x + CAR_WIDTH / 2;
        expect(Math.max(...final) <= l || Math.min(...final) >= r).toBe(true);
      }
    }
  });
});
