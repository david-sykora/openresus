import { describe, expect, it } from "vitest";

import { SEED } from "../pulse/pulse-fixtures.test-support.js";
import { createBreathSchedule } from "./breath-schedule.js";
import { sampleCapnogram } from "./sample-capnogram.js";

/**
 * The shape of a breath measured on the sampled output of
 * `sampleCapnogram` (1 ms grid) for several respiratory rates.
 */

const ETCO2 = 38;
const RATES_PER_MIN: readonly number[] = [8, 12, 20, 30];
const SAMPLE_RATE_HZ = 1000;
const STEP_MS = 1000 / SAMPLE_RATE_HZ;
/** The breath that is measured: the third one, so a breath comes before and after it. */
const MEASURED_BREATH_AT_FRACTION = 2.5;
const LEAD_MS = 300;

interface MeasuredBreath {
  /** Samples from `LEAD_MS` before the start of the breath to `LEAD_MS` after its end. */
  readonly values: readonly number[];
  /** Length of the breath cycle in milliseconds. */
  readonly intervalMs: number;
  /** Index of the first sample of the breath. */
  readonly start: number;
}

function measure(rr: number): MeasuredBreath {
  const schedule = createBreathSchedule({ seed: SEED, startedAtMs: 0, rr });
  const cycle = schedule.cycleAt((MEASURED_BREATH_AT_FRACTION * 60_000) / rr);
  const startMs = cycle?.startMs ?? 0;
  const endMs = cycle?.endMs ?? 0;
  const t0Ms = Math.round(startMs) - LEAD_MS;
  const count = Math.round(endMs - startMs) + 2 * LEAD_MS;
  const samples = sampleCapnogram({
    seed: SEED,
    startedAtMs: 0,
    rr,
    etco2: ETCO2,
    t0Ms,
    count,
    sampleRateHz: SAMPLE_RATE_HZ,
  });
  return {
    values: Array.from(samples),
    intervalMs: endMs - startMs,
    start: Math.round(startMs) - t0Ms,
  };
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

function indexOfMax(values: readonly number[]): number {
  return values.indexOf(Math.max(...values));
}

function firstIndexWhere(
  values: readonly number[],
  from: number,
  test: (value: number) => boolean,
): number {
  const found = values.slice(from).findIndex(test);
  return found < 0 ? Number.NaN : from + found;
}

describe.each(RATES_PER_MIN)("shape of a breath at %d breaths per minute", (rr) => {
  const breath = measure(rr);
  const { values, intervalMs, start } = breath;
  const peakIndex = indexOfMax(values);

  it("rests at the baseline 0 before the upstroke and after the foot", () => {
    expect(Math.max(...values.slice(0, start - 5))).toBeLessThan(1e-4);
    expect(values.at(start + Math.round(intervalMs) - 5) ?? 1).toBeLessThan(1e-4);
  });

  it("rises to 0.9 of the end-tidal value in 0.08 of the period, within 120 to 350 ms", () => {
    const upstrokeMs =
      (firstIndexWhere(values, start, (value) => value >= 0.9 * ETCO2) - start) * STEP_MS;

    expect(upstrokeMs).toBeGreaterThanOrEqual(120 - STEP_MS);
    expect(upstrokeMs).toBeLessThanOrEqual(350 + STEP_MS);
    expect(Math.abs(upstrokeMs - clamp(0.08 * intervalMs, 120, 350))).toBeLessThanOrEqual(2);
  });

  it("makes the upstroke S-shaped: slow start, steepest in the middle, slow end", () => {
    const reached = firstIndexWhere(values, start, (value) => value >= 0.9 * ETCO2);
    const steps = values
      .slice(start, reached)
      .map((value, index) => value - (values.at(start + index - 1) ?? 0));
    const steepest = steps.indexOf(Math.max(...steps));

    expect(steepest).toBeGreaterThan(0.3 * steps.length);
    expect(steepest).toBeLessThan(0.7 * steps.length);
    expect(steps.at(2) ?? 1).toBeLessThan(0.1 * Math.max(...steps));
    expect(steps.at(-2) ?? 1).toBeLessThan(0.1 * Math.max(...steps));
  });

  it("rises on the plateau slowly and linearly from 0.9 to 1 of the end-tidal value", () => {
    const upstroke = firstIndexWhere(values, start, (value) => value >= 0.9 * ETCO2);
    const plateau = values.slice(upstroke + Math.round(0.1 * (peakIndex - upstroke)), peakIndex);
    const slopePerMs = (plateau.at(-1) ?? 0) - (plateau.at(0) ?? 0);
    const expected = (0.1 * ETCO2) / (0.5 * intervalMs - clamp(0.08 * intervalMs, 120, 350));
    const meanSlope = slopePerMs / (plateau.length - 1);
    const deviation = plateau.map((value, index) =>
      Math.abs(value - ((plateau.at(0) ?? 0) + meanSlope * index)),
    );

    expect(meanSlope).toBeGreaterThan(0);
    expect(Math.abs(meanSlope - expected) / expected).toBeLessThan(0.05);
    expect(Math.max(...deviation)).toBeLessThan(0.002 * ETCO2);
    expect(values.at(upstroke) ?? 0).toBeCloseTo(0.9 * ETCO2, 0);
  });

  it("takes 0.5 of the period for phases II and III", () => {
    const expiratoryFraction = (peakIndex - start) / intervalMs;

    expect(Math.abs(expiratoryFraction - 0.5)).toBeLessThan(0.003);
  });

  it("keeps the maximum of the breath at the end-tidal value", () => {
    expect(Math.max(...values)).toBeGreaterThan(ETCO2 - 0.01);
    expect(Math.max(...values)).toBeLessThanOrEqual(ETCO2 + 1e-4);
  });

  it("falls from the end-tidal value to 0.1 of it in 0.06 of the period, within 100 to 250 ms", () => {
    const fallMs =
      (firstIndexWhere(values, peakIndex, (value) => value <= 0.1 * ETCO2) - peakIndex) * STEP_MS;

    expect(fallMs).toBeGreaterThanOrEqual(100 - STEP_MS);
    expect(fallMs).toBeLessThanOrEqual(250 + STEP_MS);
    expect(Math.abs(fallMs - clamp(0.06 * intervalMs, 100, 250))).toBeLessThanOrEqual(2);
  });

  it("ends the downstroke in a rounded foot that reaches 0 within another 150 ms", () => {
    const at10 = firstIndexWhere(values, peakIndex, (value) => value <= 0.1 * ETCO2);
    const at0 = firstIndexWhere(values, at10, (value) => value < 1e-3);
    const footSteps = values
      .slice(at10, at0 + 1)
      .map((value, index) => value - (values.at(at10 + index - 1) ?? value));

    expect((at0 - at10) * STEP_MS).toBeLessThanOrEqual(150 + STEP_MS);
    expect(footSteps.slice(1).every((step) => step <= 1e-9)).toBe(true);
    expect(Math.abs(footSteps.at(-1) ?? 1)).toBeLessThan(
      0.1 * Math.abs(footSteps.at(1) ?? 0) + 1e-3,
    );
  });

  it("has no corner: the slope changes smoothly everywhere in the breath", () => {
    const from = start - 20;
    const to = start + Math.round(intervalMs) + 20;
    const slice = values.slice(from, to);
    const steps = slice.slice(1).map((value, index) => value - (slice.at(index) ?? 0));
    const bends = steps.slice(1).map((step, index) => Math.abs(step - (steps.at(index) ?? 0)));

    expect(Math.max(...bends)).toBeLessThan(0.05 * Math.max(...steps.map(Math.abs)));
  });

  it("has no jump at the period boundary: the trace is 0 at the end of a breath and at the start of the next", () => {
    const boundary = start + Math.round(intervalMs);
    const steps = values.slice(1).map((value, index) => Math.abs(value - (values.at(index) ?? 0)));

    expect(Math.max(...steps)).toBeLessThan(0.016 * ETCO2);
    expect(values.at(boundary - 1) ?? 1).toBeLessThan(1e-4);
    expect(Math.abs((values.at(boundary + 1) ?? 1) - (values.at(boundary - 1) ?? 0))).toBeLessThan(
      0.002 * ETCO2,
    );
  });
});

describe("several breaths in a row", () => {
  it.each(RATES_PER_MIN)("stays continuous over many breaths at %d breaths per minute", (rr) => {
    const samples = sampleCapnogram({
      seed: SEED,
      startedAtMs: 0,
      rr,
      etco2: ETCO2,
      t0Ms: 0,
      count: 60_000,
      sampleRateHz: SAMPLE_RATE_HZ,
    });
    const steps = Array.from(samples.subarray(1)).map((value, index) =>
      Math.abs(value - (samples.at(index) ?? 0)),
    );

    expect(Math.max(...steps)).toBeLessThan(0.016 * ETCO2);
    expect(Math.max(...samples)).toBeLessThanOrEqual(ETCO2 + 1e-4);
    expect(Math.min(...samples)).toBeGreaterThanOrEqual(0);
  });

  it("keeps the end-tidal value of the CPR capnogram as the highest value", () => {
    const samples = sampleCapnogram({
      seed: SEED,
      startedAtMs: 0,
      rr: 10,
      etco2: 20,
      t0Ms: 0,
      count: 1200,
      cpr: { rateCpm: 110, quality: 1 },
    });

    expect(Math.max(...samples)).toBeLessThanOrEqual(20 + 1e-4);
    expect(Math.max(...samples)).toBeGreaterThan(19);
  });
});
