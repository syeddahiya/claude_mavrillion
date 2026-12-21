import { describe, expect, it } from "vitest";
import { MAX_SCORE } from "@/lib/game/config";
import { createDeadlineClock } from "@/lib/client/deadline";
import {
  CAR_WIDTH, FREE_EVERY, ROUTE_LENGTH, SLOT_PITCH, SLOT_WIDTH, buildSlots, chooseParkingSlot,
  occupancyAt, parkedCarBounds, scoreToWorldX,
} from "@/lib/scene/world";

describe("world mapping", () => {
  it("maps 0 to the entrance and 700 to the end of the route, monotonically", () => {
    expect(scoreToWorldX(0)).toBe(0);
    expect(scoreToWorldX(MAX_SCORE)).toBe(ROUTE_LENGTH);
    expect(scoreToWorldX(9999)).toBe(ROUTE_LENGTH);
    // Rarer answers move farther.
    expect(scoreToWorldX(100)).toBeGreaterThan(scoreToWorldX(70));
    expect(scoreToWorldX(70)).toBeGreaterThan(scoreToWorldX(10));
  });
  it("gets less crowded toward the end, deterministically", () => {
    expect(occupancyAt(0)).toBeGreaterThan(occupancyAt(ROUTE_LENGTH / 2));
    expect(occupancyAt(ROUTE_LENGTH / 2)).toBeGreaterThan(occupancyAt(ROUTE_LENGTH));
    expect(buildSlots()).toEqual(buildSlots());
  });
});

describe("parking", () => {
  const slots = buildSlots();
  it("always selects an unoccupied slot, for every supported score", () => {
    for (let score = 0; score <= MAX_SCORE; score++) {
      const s = chooseParkingSlot(slots, scoreToWorldX(score));
      expect(s.occupied).toBe(false);
      expect(Math.abs(s.x - scoreToWorldX(score))).toBeLessThanOrEqual(FREE_EVERY * SLOT_PITCH);
    }
  });
  it("fits the car inside the slot and clear of every occupied neighbour", () => {
    expect(CAR_WIDTH).toBeLessThan(SLOT_WIDTH);
    for (let score = 0; score <= MAX_SCORE; score += 5) {
      const s = chooseParkingSlot(slots, scoreToWorldX(score));
      const car = parkedCarBounds(s);
      expect(car.left).toBeGreaterThanOrEqual(s.x - s.width / 2);
      expect(car.right).toBeLessThanOrEqual(s.x + s.width / 2);
      for (const o of slots.filter((o) => o.occupied)) {
        const ob = parkedCarBounds(o);
        expect(car.right <= ob.left || car.left >= ob.right).toBe(true);
      }
    }
  });
  it("is deterministic and prefers a slot ahead of the earned position", () => {
    const x = scoreToWorldX(300);
    const a = chooseParkingSlot(slots, x);
    expect(chooseParkingSlot(slots, x)).toEqual(a);
    expect(a.x).toBeGreaterThanOrEqual(x);
  });
  it("uses a documented overflow bay when no slot is free", () => {
    const full = slots.map((s) => ({ ...s, occupied: true }));
    const s = chooseParkingSlot(full, 500);
    expect(s.occupied).toBe(false);
    expect(s.x).toBe(full[full.length - 1].x + SLOT_PITCH);
  });
  it("leaves the end of the lot open", () => {
    const tail = slots.filter((s) => s.x > ROUTE_LENGTH + 100);
    expect(tail.length).toBeGreaterThan(0);
    expect(tail.every((s) => !s.occupied)).toBe(true);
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
