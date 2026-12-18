import { describe, expect, it } from "vitest";

import { SEED } from "../pulse/pulse-fixtures.test-support.js";
import { PLETH_PROFILE } from "../pulse/pulse-profiles.js";
import { pulseFraction } from "../pulse/pulse-shape.js";
import { createBeatSchedule } from "../schedule/create-beat-schedule.js";
import { makeRhythm } from "../schedule/fixtures.test-support.js";
import { samplePleth } from "./sample-pleth.js";

/**
 * The shape of a pleth pulse measured on the sampled output of
 * `samplePleth` (1 ms grid, regular rhythm) for several heart rates.
 */

const HEART_RATES_BPM: readonly number[] = [50, 80, 120, 160];
const SAMPLE_RATE_HZ = 1000;
const PERFUSION_INDEX = 4;
const PLETH_DELAY_MS = 200;
const LEAD_MS = 150;

interface MeasuredPulse {
  /** The pulse of one beat from `LEAD_MS` before its foot, normalised to a height of 1. */
  readonly values: readonly number[];
  /** Length of the beat in milliseconds. */
  readonly intervalMs: number;
  /** Index of the foot of the pulse. */
  readonly foot: number;
}

function rhythmAt(rateBpm: number): ReturnType<typeof makeRhythm> {
  return makeRhythm({
    generatorId: "sinus",
    params: { prMs: 160, qrsMs: 90, rateVariability: 0, morphology: "normal" },
    rateBpm,
    seed: SEED,
  });
}

function measure(rateBpm: number): MeasuredPulse {
  const rhythm = rhythmAt(rateBpm);
  const onsets = createBeatSchedule(rhythm)
    .beatsBetween(0, 12_000)
    .filter((event) => event.qrsMs > 0)
    .map((event) => event.at);
  const onset = onsets.at(4) ?? 0;
  const intervalMs = (onsets.at(5) ?? 0) - onset;
  const footMs = Math.round(onset + PLETH_DELAY_MS);
  const count = Math.round(intervalMs) + 2 * LEAD_MS;
  const samples = samplePleth({
    rhythm,
    perfusionIndex: PERFUSION_INDEX,
    t0Ms: footMs - LEAD_MS,
    count,
    sampleRateHz: SAMPLE_RATE_HZ,
  });
  return {
    values: Array.from(samples, (value) => value / PERFUSION_INDEX),
    intervalMs,
    foot: LEAD_MS,
  };
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), high);
}

function slopes(values: readonly number[]): readonly number[] {
  return values.slice(1).map((value, index) => value - (values.at(index) ?? 0));
}

function localMinimumAfter(values: readonly number[], from: number): number {
  const found = values
    .slice(from)
    .findIndex(
      (value, index) =>
        index > 0 &&
        value <= (values.at(from + index - 1) ?? -Infinity) &&
        value < (values.at(from + index + 1) ?? -Infinity),
    );
  return found < 0 ? Number.NaN : from + found;
}

function localMaximumAfter(values: readonly number[], from: number): number {
  const found = values
    .slice(from)
    .findIndex(
      (value, index) =>
        index > 0 &&
        value >= (values.at(from + index - 1) ?? Infinity) &&
        value > (values.at(from + index + 1) ?? Infinity),
    );
  return found < 0 ? Number.NaN : from + found;
}

describe.each(HEART_RATES_BPM)("shape of a pleth pulse at %d beats per minute", (rate) => {
  const { values, intervalMs, foot } = measure(rate);
  const peak = values.indexOf(Math.max(...values));
  const notch = localMinimumAfter(values, peak);
  const dicrotic = localMaximumAfter(values, notch);
  const end = foot + Math.round(intervalMs);

  it("rises from the minimum to the peak in 0.15 of the beat, within 80 to 180 ms", () => {
    const riseMs = peak - foot;

    expect(riseMs).toBeGreaterThanOrEqual(80 - 1);
    expect(riseMs).toBeLessThanOrEqual(180 + 1);
    expect(Math.abs(riseMs - clamp(0.15 * intervalMs, 80, 180))).toBeLessThanOrEqual(2);
    expect(Math.max(...values)).toBeCloseTo(1, 3);
  });

  it("starts the upstroke at the minimum 0 and rounds the peak", () => {
    expect(values.at(foot) ?? 1).toBeLessThan(1e-3);
    expect(values.at(foot + 3) ?? 1).toBeLessThan(0.02);
    expect(values.at(peak - 3) ?? 0).toBeGreaterThan(0.985);
    expect(values.at(peak + 3) ?? 0).toBeGreaterThan(0.985);
  });

  it("puts the notch 0.1 to 0.15 of the beat after the peak at 70 to 80 % of the pulse height", () => {
    const sincePeakShare = (notch - peak) / intervalMs;

    expect(sincePeakShare).toBeGreaterThanOrEqual(0.1 - 0.002);
    expect(sincePeakShare).toBeLessThanOrEqual(0.15 + 0.002);
    expect(values.at(notch) ?? 0).toBeGreaterThanOrEqual(0.7);
    expect(values.at(notch) ?? 1).toBeLessThanOrEqual(0.8);
  });

  it("makes the notch a small dip of 3 to 6 % of the pulse height followed by a small rise", () => {
    const dip = (values.at(dicrotic) ?? 0) - (values.at(notch) ?? 1);

    expect(dicrotic).toBeGreaterThan(notch);
    expect(dip).toBeGreaterThanOrEqual(0.03);
    expect(dip).toBeLessThanOrEqual(0.06);
  });

  it("runs out in a nearly linear decline to the minimum just before the next upstroke", () => {
    const from = dicrotic + Math.round(0.25 * (end - dicrotic));
    const to = end - Math.round(0.08 * intervalMs);
    const line = (index: number): number =>
      (values.at(from) ?? 0) +
      (((values.at(to) ?? 0) - (values.at(from) ?? 0)) * (index - from)) / (to - from);
    const deviation = values
      .slice(from, to + 1)
      .map((value, index) => Math.abs(value - line(from + index)));
    const decline = slopes(values.slice(dicrotic, end));

    expect(Math.max(...deviation)).toBeLessThan(0.01);
    expect(decline.every((step) => step <= 1e-9)).toBe(true);
    expect(values.at(end - 1) ?? 1).toBeLessThan(0.005);
    expect(values.indexOf(Math.min(...values.slice(peak, end + 1)), peak)).toBeGreaterThanOrEqual(
      end - Math.round(0.03 * intervalMs),
    );
  });

  it("has no flat diastolic segment: the decline keeps its slope up to the foot", () => {
    const from = dicrotic + Math.round(0.2 * (end - dicrotic));
    const to = end - Math.round(0.08 * intervalMs);
    const meanSlope = ((values.at(to) ?? 0) - (values.at(from) ?? 0)) / (to - from);
    const steps = slopes(values.slice(from, to + 1));

    expect(meanSlope).toBeLessThan(0);
    expect(steps.every((step) => step <= 0.6 * meanSlope)).toBe(true);
  });

  it("joins one beat to the next without a jump", () => {
    const steps = slopes(values).map(Math.abs);

    expect(Math.abs((values.at(end + 1) ?? 1) - (values.at(end - 1) ?? 0))).toBeLessThan(0.002);
    expect(Math.max(...steps)).toBeLessThan(0.021);
  });

  it("has no corner: the slope changes smoothly everywhere in the beat", () => {
    const slice = values.slice(foot - 10, end + 10);
    const steps = slopes(slice);
    const bends = slopes(steps).map(Math.abs);

    expect(Math.max(...bends)).toBeLessThan(0.1 * Math.max(...steps.map(Math.abs)));
  });
});

describe("pulse at the default sample rate", () => {
  it.each(HEART_RATES_BPM)(
    "keeps the pulse height at the perfusion index at %d beats per minute",
    (rate) => {
      const samples = samplePleth({
        rhythm: rhythmAt(rate),
        perfusionIndex: PERFUSION_INDEX,
        t0Ms: 2000,
        count: 500,
      });

      expect(Math.max(...samples)).toBeCloseTo(PERFUSION_INDEX, 1);
      expect(Math.min(...samples)).toBeGreaterThanOrEqual(0);
    },
  );
});

describe("pulse at the limits of the beat length", () => {
  it.each([200, 250, 400, 2000, 5000])(
    "keeps a whole pulse between 0 and 1 for a beat of %d ms",
    (intervalMs) => {
      const values = Array.from({ length: intervalMs }, (_, ms) =>
        pulseFraction(PLETH_PROFILE, ms, intervalMs),
      );
      const peak = values.indexOf(Math.max(...values));
      const notch = localMinimumAfter(values, peak);

      expect(values.at(0)).toBe(0);
      expect(Math.max(...values)).toBeCloseTo(1, 6);
      expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
      expect(values.at(-1) ?? 1).toBeLessThan(0.02);
      expect(peak).toBeLessThanOrEqual(180);
      expect(peak).toBeLessThanOrEqual(0.3 * intervalMs);
      expect(notch).toBeGreaterThan(peak);
      expect(Math.max(...slopes(values).map(Math.abs))).toBeLessThan(
        0.02 * (80 / Math.min(80, 0.3 * intervalMs)),
      );
    },
  );

  it("is 0 before the onset and from the end of the beat on", () => {
    expect(pulseFraction(PLETH_PROFILE, -1, 800)).toBe(0);
    expect(pulseFraction(PLETH_PROFILE, 0, 800)).toBe(0);
    expect(pulseFraction(PLETH_PROFILE, 800, 800)).toBe(0);
    expect(pulseFraction(PLETH_PROFILE, 5000, 800)).toBe(0);
  });
});
