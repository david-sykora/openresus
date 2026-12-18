import { describe, expect, it } from "vitest";

import {
  DOWNSTROKE_END_SHARE,
  EXHALATION_SHARE,
  FOOT_MS,
  PLATEAU_START_SHARE,
  breathFraction,
  breathTimes,
} from "./capnogram-shape.js";

const INTERVAL_MS = 3750;
const TIMES = breathTimes(INTERVAL_MS);

function curve(intervalMs: number): readonly number[] {
  return Array.from({ length: Math.round(intervalMs) }, (_, ms) => breathFraction(ms, intervalMs));
}

describe("shape of a breath as a function", () => {
  it("is 0 before the exhalation and at its start", () => {
    expect(breathFraction(-100, INTERVAL_MS)).toBe(0);
    expect(breathFraction(0, INTERVAL_MS)).toBe(0);
  });

  it("takes the times of the upstroke, exhalation, downstroke and foot from the period", () => {
    expect(breathTimes(3750)).toEqual({
      upstrokeMs: 300,
      exhaleMs: 1875,
      downstrokeMs: 225,
      footMs: FOOT_MS,
    });
    expect(EXHALATION_SHARE).toBe(0.5);
  });

  it("clamps the upstroke to 120 to 350 ms and the downstroke to 100 to 250 ms", () => {
    expect(breathTimes(7500).upstrokeMs).toBe(350);
    expect(breathTimes(5000).upstrokeMs).toBe(350);
    expect(breathTimes(2000).upstrokeMs).toBe(160);
    expect(breathTimes(1500).upstrokeMs).toBe(120);
    expect(breathTimes(1000).upstrokeMs).toBe(120);
    expect(breathTimes(7500).downstrokeMs).toBe(250);
    expect(breathTimes(5000).downstrokeMs).toBe(250);
    expect(breathTimes(2000).downstrokeMs).toBe(120);
    expect(breathTimes(1000).downstrokeMs).toBe(100);
  });

  it("rises monotonically in the upstroke to the start of the plateau", () => {
    const upstroke = Array.from({ length: TIMES.upstrokeMs }, (_, ms) =>
      breathFraction(ms, INTERVAL_MS),
    );

    expect(upstroke.every((value, ms) => ms === 0 || value >= (upstroke.at(ms - 1) ?? 0))).toBe(
      true,
    );
    expect(breathFraction(TIMES.upstrokeMs, INTERVAL_MS)).toBeCloseTo(PLATEAU_START_SHARE, 9);
    expect(breathFraction(TIMES.upstrokeMs / 2, INTERVAL_MS)).toBeCloseTo(
      PLATEAU_START_SHARE / 2,
      2,
    );
  });

  it("has a linear plateau from 0.9 that ends at exactly 1", () => {
    const from = TIMES.upstrokeMs;
    const to = TIMES.exhaleMs;
    const quarter = from + (to - from) / 4;
    const slope = (1 - PLATEAU_START_SHARE) / (to - from);

    expect(breathFraction(quarter, INTERVAL_MS)).toBeCloseTo(
      PLATEAU_START_SHARE + slope * (quarter - from),
      9,
    );
    expect(breathFraction(to, INTERVAL_MS)).toBeCloseTo(1, 9);
    expect(Math.max(...curve(INTERVAL_MS))).toBeLessThanOrEqual(1);
  });

  it("falls from 1 to 0.1 in the downstroke and on to 0 in the foot", () => {
    const downstrokeEnd = TIMES.exhaleMs + TIMES.downstrokeMs;
    const downstroke = Array.from({ length: Math.floor(TIMES.downstrokeMs) }, (_, ms) =>
      breathFraction(TIMES.exhaleMs + ms, INTERVAL_MS),
    );
    const foot = Array.from({ length: FOOT_MS }, (_, ms) =>
      breathFraction(downstrokeEnd + ms, INTERVAL_MS),
    );

    expect(downstroke.every((value, ms) => ms === 0 || value <= (downstroke.at(ms - 1) ?? 1))).toBe(
      true,
    );
    expect(breathFraction(downstrokeEnd, INTERVAL_MS)).toBeCloseTo(DOWNSTROKE_END_SHARE, 9);
    expect(foot.every((value, ms) => ms === 0 || value <= (foot.at(ms - 1) ?? 1))).toBe(true);
    expect(breathFraction(downstrokeEnd + FOOT_MS, INTERVAL_MS)).toBe(0);
  });

  it("rests at the baseline from the end of the foot to the next breath", () => {
    for (let ms = TIMES.exhaleMs + TIMES.downstrokeMs + FOOT_MS; ms < INTERVAL_MS; ms += 50) {
      expect(breathFraction(ms, INTERVAL_MS)).toBe(0);
    }
  });

  it("has no jump larger than the steepest stroke", () => {
    const values = curve(INTERVAL_MS);
    const steps = values.slice(1).map((value, index) => Math.abs(value - (values.at(index) ?? 0)));

    expect(Math.max(...steps)).toBeLessThan(0.02);
  });

  it("shortens the strokes at very fast respiratory rates, so a breath stays whole", () => {
    const fast = curve(600);

    expect(Math.max(...fast)).toBeGreaterThan(0.99);
    expect(fast.at(-1) ?? 1).toBe(0);
    expect(breathTimes(600).upstrokeMs).toBeLessThanOrEqual(0.25 * 600);
    expect(breathTimes(600).downstrokeMs).toBeLessThanOrEqual(0.15 * 600);
    expect(breathTimes(600).footMs).toBeLessThanOrEqual(0.2 * 600);
  });

  it("stays between 0 and 1 at every rate the vitals allow", () => {
    for (const intervalMs of [1000, 1500, 2400, 6000, 20_000]) {
      const values = curve(intervalMs);

      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...values)).toBeLessThanOrEqual(1);
    }
  });
});
