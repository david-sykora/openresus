import { describe, expect, it } from "vitest";

import { tReRiseMmOf, tTailMinMmOf, tTurnsOf, turnsOf } from "./t-readings.test-support.js";

import type { BeatTiming, LeadSignal } from "../measure/lead-signal.test-support.js";

/**
 * The readings of the T wave that `acs/t-readings.test-support.ts` adds to the measures of
 * `measure/`: the number of turns of the signal (hysteresis 0.3 mm), the lowest value after the
 * T-peak time of the normal template and the rise after the first maximum.
 */

/** The hysteresis of the turn count in millivolts (0.3 mm at 10 mm/mV). */
const HYSTERESIS_MV = 0.03;

/** The beat of the synthetic signals: QRS onset at 100 ms, QRS 90 ms, so J at 190 ms, the T window from 270 ms and the T end at 496 ms. */
const BEAT: BeatTiming = { onsetMs: 100, qrsMs: 90 };
const T_END_MS = 496;

/** A signal at 1000 Hz from 0 to 600 ms that is zero except where `shape` gives a value (millivolts at a session time). */
function signalOf(shape: (timeMs: number) => number): LeadSignal {
  return {
    samples: Float64Array.from({ length: 600 }, (_, timeMs) => shape(timeMs)),
    startMs: 0,
    sampleRateHz: 1000,
  };
}

describe("the number of turns of a series", () => {
  it("counts none for a flat series and for a monotone rise or fall", () => {
    expect(turnsOf([0, 0, 0, 0], HYSTERESIS_MV)).toBe(0);
    expect(turnsOf([0, 0.1, 0.2, 0.3, 0.5], HYSTERESIS_MV)).toBe(0);
    expect(turnsOf([0.5, 0.3, 0.1, -0.2], HYSTERESIS_MV)).toBe(0);
    expect(turnsOf([], HYSTERESIS_MV)).toBe(0);
  });

  it("counts one turn for a single hump, up or down, and two for a two-phase wave", () => {
    expect(turnsOf([0, 0.2, 0.4, 0.2, 0], HYSTERESIS_MV)).toBe(1);
    expect(turnsOf([0, -0.2, -0.4, -0.2, 0], HYSTERESIS_MV)).toBe(1);
    expect(turnsOf([0, 0.4, 0, -0.4, 0], HYSTERESIS_MV)).toBe(2);
    expect(turnsOf([0.4, 0, 0.4, 0, 0.4], HYSTERESIS_MV)).toBe(3);
  });

  it("ignores a reversal smaller than the hysteresis and counts one of the hysteresis", () => {
    const ripple = (depth: number): number[] => [0, 0.2, 0.2 - depth, 0.2, 0.4, 0.2, 0];

    expect(turnsOf(ripple(0.029), HYSTERESIS_MV)).toBe(1);
    expect(turnsOf(ripple(0.03), HYSTERESIS_MV)).toBe(3);
    expect(turnsOf(ripple(0.1), HYSTERESIS_MV)).toBe(3);
  });

  it("reads the turns of the T window of a signal, from J + 80 ms to the T end", () => {
    const hump = signalOf((timeMs) => (timeMs > 270 && timeMs < 450 ? 0.2 : 0));
    const twoPhase = signalOf((timeMs) =>
      timeMs > 270 && timeMs < 330 ? 0.2 : timeMs > 400 && timeMs < 450 ? -0.2 : 0,
    );
    const before = signalOf((timeMs) => (timeMs > 190 && timeMs < 260 ? 0.5 : 0));

    expect(tTurnsOf(hump, BEAT, T_END_MS)).toBe(1);
    expect(tTurnsOf(twoPhase, BEAT, T_END_MS)).toBe(2);
    expect(tTurnsOf(before, BEAT, T_END_MS)).toBe(0);
  });
});

describe("the lowest value after the T-peak time", () => {
  it("reads the lowest value from J + 198 ms to the T end in millimetres, below or above the baseline", () => {
    const dip = signalOf((timeMs) =>
      timeMs > 450 && timeMs < 480 ? -0.02 : timeMs > 190 ? 0.1 : 0,
    );
    const positive = signalOf((timeMs) => (timeMs > 190 ? 0.1 : 0));

    expect(tTailMinMmOf(dip, BEAT, T_END_MS)).toBeCloseTo(-0.2, 6);
    expect(tTailMinMmOf(positive, BEAT, T_END_MS)).toBeCloseTo(1, 6);
  });

  it("does not look before J + 198 ms", () => {
    const early = signalOf((timeMs) => (timeMs > 300 && timeMs < 380 ? -0.5 : 0));

    expect(tTailMinMmOf(early, BEAT, T_END_MS)).toBeCloseTo(0, 6);
  });
});

describe("the rise after the first maximum", () => {
  it("is 0 for one lobe, and the height of the rise for a second lobe after a dip", () => {
    const oneLobe = signalOf((timeMs) =>
      timeMs > 280 && timeMs < 400 ? Math.sin(((timeMs - 280) * Math.PI) / 120) * 0.3 : 0,
    );
    const twoLobes = signalOf((timeMs) => (timeMs < 330 ? 0.3 : timeMs < 380 ? 0.1 : 0.25));

    expect(tReRiseMmOf(oneLobe, BEAT, T_END_MS)).toBeLessThan(0.05);
    expect(tReRiseMmOf(twoLobes, BEAT, T_END_MS)).toBeCloseTo(1.5, 6);
  });

  it("counts a second lobe that is higher than the first: small hump, dip, taller hump", () => {
    const hump = (timeMs: number, from: number, to: number, heightMv: number): number =>
      timeMs > from && timeMs < to
        ? heightMv * Math.sin(((timeMs - from) * Math.PI) / (to - from))
        : 0;
    const taller = signalOf((timeMs) => hump(timeMs, 270, 340, 0.1) + hump(timeMs, 360, 440, 0.3));
    const lower = signalOf((timeMs) => hump(timeMs, 270, 340, 0.3) + hump(timeMs, 360, 440, 0.1));
    const ripple = signalOf((timeMs) => hump(timeMs, 270, 440, 0.3) - hump(timeMs, 340, 360, 0.01));

    expect(tReRiseMmOf(taller, BEAT, T_END_MS)).toBeGreaterThan(2);
    expect(tReRiseMmOf(lower, BEAT, T_END_MS)).toBeGreaterThan(0.9);
    // A dip of 0.1 mm or less in a falling flank is a ripple of the same lobe only below the 0.05 mm of the first maximum.
    expect(tReRiseMmOf(ripple, BEAT, T_END_MS)).toBeLessThan(0.2);
  });

  it("does not take the start of a falling window for a maximum", () => {
    const fallThenHump = signalOf((timeMs) => (timeMs < 300 ? 0.1 - (timeMs - 270) * 0.001 : 0.3));

    expect(tReRiseMmOf(fallThenHump, BEAT, T_END_MS)).toBeCloseTo(0, 6);
  });

  it("starts at the first maximum, so a rise before it does not count", () => {
    const rising = signalOf((timeMs) => (timeMs < 330 ? 0 : 0.4));

    expect(tReRiseMmOf(rising, BEAT, T_END_MS)).toBeCloseTo(0, 6);
  });
});
