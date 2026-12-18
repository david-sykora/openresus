import { describe, expect, it } from "vitest";

import {
  DEFAULT_EASING,
  easeProgress,
  evaluateVital,
  immediateTransition,
  retarget,
  steadyTarget,
} from "./vital-target.js";

import type { VitalTarget } from "./vital-target.js";

function ramp(overrides: Partial<VitalTarget> = {}): VitalTarget {
  return { from: 80, to: 120, startMs: 1_000, durationMs: 4_000, easing: "linear", ...overrides };
}

describe("evaluateVital", () => {
  it("returns the start value before the start time", () => {
    expect(evaluateVital(ramp(), 0)).toBe(80);
    expect(evaluateVital(ramp(), 999)).toBe(80);
  });

  it("returns the start value at the start time of a transition with a duration", () => {
    expect(evaluateVital(ramp(), 1_000)).toBe(80);
  });

  it("interpolates linearly inside the duration", () => {
    expect(evaluateVital(ramp(), 2_000)).toBe(90);
    expect(evaluateVital(ramp(), 3_000)).toBe(100);
    expect(evaluateVital(ramp(), 4_000)).toBe(110);
  });

  it("returns the end value at the end time and after it", () => {
    expect(evaluateVital(ramp(), 5_000)).toBe(120);
    expect(evaluateVital(ramp(), 5_001)).toBe(120);
    expect(evaluateVital(ramp(), 1_000_000)).toBe(120);
  });

  it("interpolates downwards", () => {
    expect(evaluateVital(ramp({ from: 120, to: 80 }), 3_000)).toBe(100);
  });

  it("jumps at the start time when the duration is 0", () => {
    const jump = ramp({ durationMs: 0 });

    expect(evaluateVital(jump, 999)).toBe(80);
    expect(evaluateVital(jump, 1_000)).toBe(120);
    expect(evaluateVital(jump, 1_001)).toBe(120);
  });

  it("eases in and out: slower than linear at the ends, equal in the middle", () => {
    const eased = ramp({ easing: "easeInOut" });

    expect(evaluateVital(eased, 1_000 + 1_000)).toBeLessThan(90);
    expect(evaluateVital(eased, 1_000 + 2_000)).toBe(100);
    expect(evaluateVital(eased, 1_000 + 3_000)).toBeGreaterThan(110);
  });

  it("never leaves the range of the end values, also with fractional steps", () => {
    const target: VitalTarget = {
      from: 0.1,
      to: 0.3,
      startMs: 0,
      durationMs: 3,
      easing: "linear",
    };

    for (const atMs of [0, 1, 2, 3]) {
      const value = evaluateVital(target, atMs);

      expect(value).toBeGreaterThanOrEqual(0.1);
      expect(value).toBeLessThanOrEqual(0.3);
    }
  });
});

describe("easeProgress", () => {
  it("keeps linear progress as it is", () => {
    expect(easeProgress("linear", 0.25)).toBe(0.25);
  });

  it("maps 0, 0.5 and 1 to themselves for easeInOut", () => {
    expect(easeProgress("easeInOut", 0)).toBe(0);
    expect(easeProgress("easeInOut", 0.5)).toBe(0.5);
    expect(easeProgress("easeInOut", 1)).toBe(1);
  });

  it("starts slower than linear for easeInOut", () => {
    expect(easeProgress("easeInOut", 0.25)).toBeCloseTo(0.15625);
  });
});

describe("target constructors", () => {
  it("builds a steady target that holds one value", () => {
    const target = steadyTarget(98, 500);

    expect(target).toEqual({ from: 98, to: 98, startMs: 500, durationMs: 0, easing: "linear" });
    expect(evaluateVital(target, 0)).toBe(98);
    expect(evaluateVital(target, 10_000)).toBe(98);
  });

  it("describes an immediate transition with the default easing", () => {
    expect(immediateTransition(700)).toEqual({
      startMs: 700,
      durationMs: 0,
      easing: DEFAULT_EASING,
    });
    expect(DEFAULT_EASING).toBe("linear");
  });

  it("starts a retarget from the value the vital has at that moment", () => {
    const next = retarget(ramp(), 60, { startMs: 3_000, durationMs: 2_000, easing: "easeInOut" });

    expect(next).toEqual({
      from: 100,
      to: 60,
      startMs: 3_000,
      durationMs: 2_000,
      easing: "easeInOut",
    });
  });

  it("does not jump when a retarget interrupts a transition", () => {
    const next = retarget(ramp(), 60, { startMs: 3_000, durationMs: 2_000, easing: "linear" });

    expect(evaluateVital(next, 3_000)).toBe(evaluateVital(ramp(), 3_000));
  });

  it("does not change the target it retargets", () => {
    const original = Object.freeze(ramp());

    retarget(original, 60, immediateTransition(2_000));

    expect(original).toEqual(ramp());
  });
});
