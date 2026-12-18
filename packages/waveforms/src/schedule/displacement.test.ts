import { describe, expect, it } from "vitest";

import {
  RESPIRATORY_PERIOD_MAX_MS,
  RESPIRATORY_PERIOD_MIN_MS,
  createDisplacement,
  displacementLimitMs,
} from "./displacement.js";
import { FIXTURE_SEED } from "./fixtures.test-support.js";

import type { Displacement, DisplacementOptions } from "./displacement.js";

const PERIOD_MS = 500;
const BEATS = 240;

function shifts(displacement: Displacement, count: number): readonly number[] {
  return Array.from({ length: count }, (_, index) => displacement.shiftMs(index));
}

function intervalsOf(moved: readonly number[], periodMs: number): readonly number[] {
  return moved.slice(1).map((shift, index) => periodMs + shift - (moved.at(index) ?? 0));
}

function standardDeviation(values: readonly number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function options(overrides: Partial<DisplacementOptions>): DisplacementOptions {
  return {
    seed: FIXTURE_SEED,
    periodMs: PERIOD_MS,
    noiseVariability: 0,
    respiratoryVariability: 0,
    ...overrides,
  };
}

describe("displacementLimitMs", () => {
  it("keeps neighbouring beats 200 ms apart with a margin for rounding", () => {
    expect(displacementLimitMs(600)).toBe(199.5);
    expect(displacementLimitMs(201)).toBe(0);
  });

  it("allows no movement at or below the refractory minimum", () => {
    expect(displacementLimitMs(200)).toBe(0);
    expect(displacementLimitMs(100)).toBe(0);
  });
});

describe("createDisplacement", () => {
  it("never moves the first beat", () => {
    const displacement = createDisplacement(
      options({ noiseVariability: 0.2, respiratoryVariability: 0.05 }),
    );

    expect(displacement.shiftMs(0)).toBe(0);
  });

  it("gives the same movement for the same seed and index in any order", () => {
    const settings = options({ noiseVariability: 0.1, respiratoryVariability: 0.05 });
    const forward = shifts(createDisplacement(settings), 50);
    const backward = createDisplacement(settings);
    const reversed = Array.from({ length: 50 }, (_, index) =>
      backward.shiftMs(49 - index),
    ).reverse();

    expect(reversed).toEqual(forward);
  });

  it("gives other movements for another seed", () => {
    const first = shifts(createDisplacement(options({ noiseVariability: 0.1 })), 20);
    const second = shifts(createDisplacement(options({ noiseVariability: 0.1, seed: 7 })), 20);

    expect(second).not.toEqual(first);
  });

  it("does not move beats without variability", () => {
    const displacement = createDisplacement(options({}));

    expect(shifts(displacement, 20).every((shift) => shift === 0)).toBe(true);
    expect(displacement.limitMs).toBe(0);
  });

  it("makes the standard deviation of the beat interval about the noise variability", () => {
    const noiseVariability = 0.1;
    const displacement = createDisplacement(options({ noiseVariability, periodMs: 800 }));
    const moved = shifts(displacement, 2000);
    const intervals = intervalsOf(moved, 800);

    const relativeSd = standardDeviation(intervals) / 800;

    expect(relativeSd).toBeGreaterThan(noiseVariability * 0.9);
    expect(relativeSd).toBeLessThan(noiseVariability * 1.1);
  });

  it("cuts noise at 3 standard deviations", () => {
    const displacement = createDisplacement(options({ noiseVariability: 0.1, periodMs: 800 }));
    const sigma = (800 * 0.1) / Math.SQRT2;

    expect(Math.max(...shifts(displacement, 2000).map(Math.abs))).toBeLessThanOrEqual(3 * sigma);
  });

  it("never moves a beat further than the refractory limit", () => {
    const displacement = createDisplacement(options({ noiseVariability: 1, periodMs: 300 }));

    expect(Math.max(...shifts(displacement, 2000).map(Math.abs))).toBeLessThanOrEqual(
      displacement.limitMs,
    );
    expect(displacement.limitMs).toBe(49.5);
  });

  it("modulates the rate along a respiratory sine of 12 to 20 breaths per minute", () => {
    const displacement = createDisplacement(options({ respiratoryVariability: 0.05 }));
    const moved = shifts(displacement, BEATS);
    const crossings = moved.slice(1).filter((shift, index) => {
      const previous = moved.at(index) ?? 0;
      return (previous < 0 && shift >= 0) || (previous > 0 && shift <= 0);
    }).length;
    const seconds = (BEATS * PERIOD_MS) / 1000;

    // Two zero crossings per breath; 120 s hold 24 to 40 breaths.
    expect(crossings).toBeGreaterThanOrEqual(
      (2 * seconds) / (RESPIRATORY_PERIOD_MAX_MS / 1000) - 2,
    );
    expect(crossings).toBeLessThanOrEqual((2 * seconds) / (RESPIRATORY_PERIOD_MIN_MS / 1000) + 2);
  });

  it("gives another respiratory phase for another seed", () => {
    const first = shifts(createDisplacement(options({ respiratoryVariability: 0.05 })), 40);
    const second = shifts(
      createDisplacement(options({ respiratoryVariability: 0.05, seed: 99 })),
      40,
    );

    expect(second).not.toEqual(first);
  });

  it("makes the respiratory interval modulation about the respiratory variability", () => {
    const respiratoryVariability = 0.04;
    const displacement = createDisplacement(options({ respiratoryVariability, periodMs: 400 }));
    const moved = shifts(displacement, 3000);
    const intervals = intervalsOf(moved, 400);

    const relativeSd = standardDeviation(intervals) / 400;

    expect(relativeSd).toBeGreaterThan(respiratoryVariability * 0.8);
    expect(relativeSd).toBeLessThan(respiratoryVariability * 1.2);
  });
});
