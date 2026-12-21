import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MAX_SCORE } from "@/lib/game/config";
import { createDeadlineClock } from "@/lib/client/deadline";
import {
  AHEAD_TOLERANCE, CAR_WIDTH, LOT_END, ROUTE_END, ROUTE_START, SLOT_COUNT, SLOT_WIDTH, WORLD_W, ZONES,
  buildSlots, chooseParkingSlot, parkedCarBounds, scoreToWorldX,
} from "@/lib/scene/world";

describe("world mapping", () => {
  it("maps 0 to the first stall and 700 to the last, monotonically", () => {
    expect(scoreToWorldX(0)).toBe(ROUTE_START);
    expect(scoreToWorldX(MAX_SCORE)).toBe(ROUTE_END);
    expect(scoreToWorldX(9999)).toBe(ROUTE_END);
    expect(scoreToWorldX(-5)).toBe(ROUTE_START);
    // Rarer answers move farther.
    expect(scoreToWorldX(100)).toBeGreaterThan(scoreToWorldX(70));
    expect(scoreToWorldX(70)).toBeGreaterThan(scoreToWorldX(10));
    expect(scoreToWorldX(100) - scoreToWorldX(0)).toBeGreaterThan(400);
  });
  it("loads the committed layout deterministically", () => {
    const slots = buildSlots();
    expect(slots).toHaveLength(SLOT_COUNT);
    expect(buildSlots()).toEqual(slots);
    expect(new Set(slots.map((s) => s.name)).size).toBe(SLOT_COUNT);
    expect(LOT_END).toBeLessThan(WORLD_W);
  });
  it("is identical to the art pack's layout source", () => {
    const art = readFileSync("art/data/lot49.layout.json", "utf8");
    const game = readFileSync("lib/scene/lot49.layout.json", "utf8");
    expect(game).toBe(art);
  });
  it("gets less crowded by zone, from packed to open", () => {
    const slots = buildSlots();
    const occ = ZONES.map((z) => {
      const inZone = slots.filter((s) => s.x >= z.startX && s.x <= z.endX);
      return inZone.length ? inZone.filter((s) => s.occupied).length / inZone.length : 0;
    });
    expect(occ[0]).toBeGreaterThan(occ[1]);
    expect(occ[1]).toBeGreaterThan(occ[2]);
    expect(occ[occ.length - 1]).toBe(0);
  });
});

describe("parking", () => {
  const slots = buildSlots();
  it("always selects a free, standard stall for every supported score, near the earned spot", () => {
    for (let score = 0; score <= MAX_SCORE; score++) {
      const x = scoreToWorldX(score);
      const s = chooseParkingSlot(slots, x);
      expect(s.occupied).toBe(false);
      expect(s.kind).toBe("standard");
      expect(Math.abs(s.x - x)).toBeLessThanOrEqual(125);
      expect(s.x).toBeGreaterThanOrEqual(x - AHEAD_TOLERANCE);
    }
  });
  it("never assigns an accessible stall", () => {
    expect(slots.some((s) => s.kind === "accessible")).toBe(true);
    for (let score = 0; score <= MAX_SCORE; score++)
      expect(chooseParkingSlot(slots, scoreToWorldX(score)).kind).toBe("standard");
  });
  it("fits the car inside the stall with clearance from occupied neighbours", () => {
    expect(CAR_WIDTH + 4).toBeLessThanOrEqual(SLOT_WIDTH);
    for (let score = 0; score <= MAX_SCORE; score += 5) {
      const s = chooseParkingSlot(slots, scoreToWorldX(score));
      const car = parkedCarBounds(s);
      expect(car.left).toBeGreaterThanOrEqual(s.left);
      expect(car.right).toBeLessThanOrEqual(s.left + s.width);
      for (const o of slots.filter((o) => o.occupied)) {
        const ob = parkedCarBounds(o);
        expect(car.right <= ob.left || car.left >= ob.right).toBe(true);
      }
    }
  });
  it("is deterministic and prefers a stall ahead of the earned position", () => {
    const x = scoreToWorldX(300);
    const a = chooseParkingSlot(slots, x);
    expect(chooseParkingSlot(slots, x)).toEqual(a);
    expect(a.x).toBeGreaterThanOrEqual(x - AHEAD_TOLERANCE);
  });
  it("uses a documented overflow bay when no stall is free", () => {
    const full = slots.map((s) => ({ ...s, occupied: true }));
    const s = chooseParkingSlot(full, 500);
    expect(s.occupied).toBe(false);
    expect(s.x).toBe(full[full.length - 1].x + SLOT_WIDTH);
  });
});

describe("deadline clock", () => {
  it("derives remaining time from the absolute deadline, not a counter", () => {
    let perf = 1000;
    const clock = createDeadlineClock(125_000, 100_000, 1000, 1000, () => perf);
    expect(clock.remainingMs()).toBe(25_000);
    perf += 10_000; // e.g. tab hidden for 10 s with timers throttled
    expect(clock.remainingMs()).toBe(15_000);
    perf += 100_000;
    expect(clock.remainingMs()).toBe(0);
  });
  it("accounts for response latency using the request midpoint", () => {
    // 400 ms round trip: server stamped ~200 ms after send.
    const clock = createDeadlineClock(125_000, 100_000, 1000, 1400, () => 1400);
    expect(clock.remainingMs()).toBe(24_800);
  });
});
