import { describe, expect, it } from "vitest";

import { createSeededRng } from "@openresus/kernel";

import { createBandNoise } from "./band-noise.js";

import type { BandNoise } from "./band-noise.js";

function noiseOf(seed: number, components = 8): BandNoise {
  return createBandNoise(createSeededRng(seed), { lowHz: 1, highHz: 5, components });
}

function timesOf(count: number, stepMs: number): readonly number[] {
  return Array.from({ length: count }, (_, index) => index * stepMs);
}

describe("band noise", () => {
  it("repeats the same values for the same seed and time, in any order", () => {
    const first = noiseOf(11);
    const second = noiseOf(11);
    const times = timesOf(50, 37);

    const forward = times.map((time) => first.valueAt(time));
    const backward = [...times].reverse().map((time) => second.valueAt(time));

    expect(backward.reverse()).toEqual(forward);
  });

  it("gives other values for another seed", () => {
    const times = timesOf(50, 37);

    expect(times.map((time) => noiseOf(11).valueAt(time))).not.toEqual(
      times.map((time) => noiseOf(12).valueAt(time)),
    );
  });

  it("has a mean near 0 and a standard deviation near 1", () => {
    const samples = timesOf(40_000, 7).map((time) => noiseOf(5, 24).valueAt(time));
    const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
    const variance = samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / samples.length;

    expect(Math.abs(mean)).toBeLessThan(0.15);
    expect(Math.sqrt(variance)).toBeGreaterThan(0.8);
    expect(Math.sqrt(variance)).toBeLessThan(1.2);
  });

  it("never exceeds its bound", () => {
    const noise = noiseOf(3, 4);
    const peak = Math.max(...timesOf(20_000, 5).map((time) => Math.abs(noise.valueAt(time))));

    expect(peak).toBeLessThanOrEqual(noise.maxAbs);
    expect(noise.maxAbs).toBeCloseTo(Math.sqrt(2) * 2, 12);
  });

  it("moves no faster than its band allows", () => {
    // The fastest sinusoid is 5 Hz with an amplitude of sqrt(2 / n): its slope bounds the step.
    const noise = noiseOf(9, 8);
    const stepMs = 1;
    const bound = (2 * Math.PI * 5 * noise.maxAbs * stepMs) / 1000;
    const steps = timesOf(5000, stepMs).map((time) =>
      Math.abs(noise.valueAt(time + stepMs) - noise.valueAt(time)),
    );

    expect(Math.max(...steps)).toBeLessThanOrEqual(bound);
  });
});
