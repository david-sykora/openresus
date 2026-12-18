import { describe, expect, it } from "vitest";

import {
  COMMON_PERIOD_MS,
  EDGE_MARGIN_MS,
  SAMPLE_COUNT,
  SEARCH_STEP_MS,
  pictureStepOf,
} from "./flash-phase.js";
import { LandingPicturesError } from "./landing-pictures-error.js";

import type { MomentSample } from "./flash-phase.js";

/** The remainder of `value` by `period`, never negative. */
function modulo(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/**
 * The screen of an alarm that started `alarmMs` into the common period, with the seconds of the top
 * row changing `secondMs` after the start of the period: the numeric is drawn for the first 500 ms of
 * every 1000 ms and the lamp lit for the first 800 ms of every 1600 ms (D3-ALM-105, D3-ALM-111).
 */
function samplesOf(alarmMs: number, secondMs: number): readonly MomentSample[] {
  return Array.from({ length: SAMPLE_COUNT }, (_unused, index): MomentSample => {
    const ms = index * SEARCH_STEP_MS;
    return {
      drawn: modulo(ms - alarmMs, 1000) < 500,
      lit: modulo(ms - alarmMs, 1600) < 800,
      second: String(Math.floor((ms - secondMs + 100_000) / 1000)),
    };
  });
}

/** The distance in ms of a moment to the nearest edge of the flash, the lamp and the seconds of {@link samplesOf}. */
function distanceToEdges(ms: number, alarmMs: number, secondMs: number): number {
  const distances: number[] = [];
  const edgeEvery = (offset: number, period: number): void => {
    const apart = modulo(ms - offset, period);
    distances.push(Math.min(apart, period - apart));
  };
  edgeEvery(alarmMs, 500);
  edgeEvery(alarmMs, 800);
  edgeEvery(secondMs, 1000);
  return Math.min(...distances);
}

describe("the moment of the MonitorD3 picture", () => {
  it("the common period holds whole periods of the flash, the lamp and the seconds", () => {
    expect(COMMON_PERIOD_MS % 1000).toBe(0);
    expect(COMMON_PERIOD_MS % 1600).toBe(0);
    expect(SAMPLE_COUNT * SEARCH_STEP_MS).toBe(COMMON_PERIOD_MS);
    expect(EDGE_MARGIN_MS).toBe(145);
  });

  it.each([
    [0, 0],
    [0, 750],
    [250, 250],
    [500, 0],
    [725, 300],
    [1300, 625],
    [3000, 450],
    [4575, 125],
  ])(
    "with the alarm at %i ms and the seconds at %i ms the picture has the numeric drawn, the lamp lit and 120 ms to every edge",
    (alarmMs, secondMs) => {
      const samples = samplesOf(alarmMs, secondMs);
      const step = pictureStepOf(samples);
      const picked = samples.at(step);
      expect(picked?.drawn).toBe(true);
      expect(picked?.lit).toBe(true);
      expect(distanceToEdges(step * SEARCH_STEP_MS, alarmMs, secondMs)).toBeGreaterThanOrEqual(
        EDGE_MARGIN_MS,
      );
    },
  );

  it("the lamp counts: a moment 250 ms from the flash edges that the lamp turns on 50 ms later is not taken", () => {
    // The flash is drawn in [3000, 3500); the lamp turns on at 3200 (alarm at 0, lamp period 1600).
    const samples = samplesOf(0, 625);
    const step = pictureStepOf(samples);
    expect(distanceToEdges(step * SEARCH_STEP_MS, 0, 625)).toBeGreaterThanOrEqual(EDGE_MARGIN_MS);
    const flashOnly = Math.min(
      modulo(3250 - 0, 500),
      500 - modulo(3250 - 0, 500),
      modulo(3250 - 625, 1000),
      1000 - modulo(3250 - 625, 1000),
    );
    expect(flashOnly).toBeGreaterThanOrEqual(EDGE_MARGIN_MS);
    expect(distanceToEdges(3250, 0, 625)).toBeLessThan(EDGE_MARGIN_MS);
  });

  it("stops the tool when the seconds change in the middle of every drawn phase of the flash", () => {
    expect(() => pictureStepOf(samplesOf(0, 250))).toThrow(LandingPicturesError);
    expect(() => pictureStepOf(samplesOf(0, 250))).toThrow("D3_TURN_DELAY_MS");
  });

  it("takes the earliest of equally good moments", () => {
    const samples = samplesOf(0, 0);
    expect(pictureStepOf(samples)).toBe(pictureStepOf([...samples]));
  });

  it("stops the tool when the seconds change at every step", () => {
    const samples = samplesOf(0, 0).map((sample, index): MomentSample => ({
      ...sample,
      second: String(index),
    }));
    expect(() => pictureStepOf(samples)).toThrow(LandingPicturesError);
    expect(() => pictureStepOf(samples)).toThrow("No moment of 8000 ms");
  });

  it("stops the tool when the lamp is never lit", () => {
    const samples = samplesOf(0, 0).map((sample): MomentSample => ({ ...sample, lit: false }));
    expect(() => pictureStepOf(samples)).toThrow(LandingPicturesError);
  });
});
