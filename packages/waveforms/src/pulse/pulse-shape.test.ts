import { describe, expect, it } from "vitest";

import { PLETH_PROFILE } from "./pulse-profiles.js";
import { pulseFraction } from "./pulse-shape.js";

import type { PulseProfile } from "./pulse-shape.js";

function curve(profile: PulseProfile, intervalMs: number): readonly number[] {
  return Array.from({ length: intervalMs }, (_, ms) => pulseFraction(profile, ms, intervalMs));
}

describe("pulse shape", () => {
  it("pleth runs from 0 to a peak of 1 and back to 0", () => {
    for (const intervalMs of [250, 500, 800, 1200, 2500, 5000]) {
      const values = curve(PLETH_PROFILE, intervalMs);

      expect(values.at(0), `foot at ${String(intervalMs)} ms`).toBeCloseTo(0, 6);
      expect(Math.max(...values), `peak at ${String(intervalMs)} ms`).toBeCloseTo(1, 2);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(values.at(-1), `end at ${String(intervalMs)} ms`).toBeLessThan(0.02);
    }
  });

  it("is 0 before the onset and from the end of the beat on", () => {
    expect(pulseFraction(PLETH_PROFILE, -1, 800)).toBe(0);
    expect(pulseFraction(PLETH_PROFILE, 800, 800)).toBe(0);
    expect(pulseFraction(PLETH_PROFILE, 4000, 800)).toBe(0);
  });

  it("rises within the rise time of the profile and shortens the systole at fast rates", () => {
    const slow = curve(PLETH_PROFILE, 1600);
    const fast = curve(PLETH_PROFILE, 400);

    expect(slow.indexOf(Math.max(...slow))).toBeCloseTo(180, -1);
    expect(fast.indexOf(Math.max(...fast))).toBeLessThanOrEqual(120);
  });

  it("has a dicrotic notch followed by a dicrotic wave at 75 beats per minute", () => {
    const values = curve(PLETH_PROFILE, 800);
    const afterPeak = values.slice(values.indexOf(Math.max(...values)));
    const notch = afterPeak.findIndex(
      (value, index) =>
        index > 0 &&
        value < (afterPeak.at(index - 1) ?? Infinity) &&
        value <= (afterPeak.at(index + 1) ?? -Infinity),
    );
    const waveAfterNotch = Math.max(...afterPeak.slice(notch + 1, notch + 150));

    expect(notch).toBeGreaterThan(0);
    expect(waveAfterNotch).toBeGreaterThan(afterPeak.at(notch) ?? 1);
  });
});
