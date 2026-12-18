import { describe, expect, it } from "vitest";

import { heartRateOf, qrsOnsetsOf } from "./heart-rate.js";
import {
  frozenSignal,
  quietInputs,
  sinusRhythm,
  unschedulableRhythm,
  ventricularRhythm,
} from "./twelve-lead-fixtures.js";

const WINDOW_START = 20_000;
const WINDOW_END = 30_000;

/** A signal whose only segment has this rhythm. */
function signalOf(rhythm: Parameters<typeof quietInputs>[0]): ReturnType<typeof frozenSignal> {
  return frozenSignal((history) => {
    history.applyInputs(0, quietInputs(rhythm));
  });
}

describe("heart rate of a record", () => {
  it("TL-07 counts the QRS onsets of the window and divides by the span between the first and the last", () => {
    const signal = signalOf(sinusRhythm(60));
    const onsets = qrsOnsetsOf(signal);
    expect(onsets.length).toBeGreaterThanOrEqual(9);
    for (const onset of onsets) {
      expect(onset.atMs).toBeGreaterThanOrEqual(WINDOW_START);
      expect(onset.atMs).toBeLessThan(WINDOW_END);
    }
    const first = onsets[0]?.atMs ?? 0;
    const last = onsets.at(-1)?.atMs ?? 0;
    expect(heartRateOf(signal)).toBe(Math.round((60_000 * (onsets.length - 1)) / (last - first)));
    expect(heartRateOf(signal)).toBe(60);
  });

  it("TL-07 gives the rate of a fast rhythm", () => {
    expect(heartRateOf(signalOf(sinusRhythm(120)))).toBe(120);
    expect(heartRateOf(signalOf(ventricularRhythm(180)))).toBe(180);
  });

  it("TL-07 has no rate for no onset", () => {
    // The rhythm starts after the window: the engine returns no beat before the start of a rhythm.
    const signal = signalOf(sinusRhythm(60, WINDOW_END));
    expect(qrsOnsetsOf(signal)).toEqual([]);
    expect(heartRateOf(signal)).toBeUndefined();
  });

  it("TL-07 has no rate for one onset", () => {
    // 60 bpm: the rhythm starts so late that one beat fits before the window ends.
    for (let startedAtMs = WINDOW_END - 1500; startedAtMs < WINDOW_END; startedAtMs += 100) {
      const signal = signalOf(sinusRhythm(60, startedAtMs));
      if (qrsOnsetsOf(signal).length === 1) {
        expect(heartRateOf(signal)).toBeUndefined();
        return;
      }
    }
    throw new Error("No start gives exactly one onset");
  });

  it("TL-07 gives the rate for exactly two onsets", () => {
    for (let startedAtMs = WINDOW_END - 2500; startedAtMs < WINDOW_END; startedAtMs += 100) {
      const signal = signalOf(sinusRhythm(60, startedAtMs));
      const onsets = qrsOnsetsOf(signal);
      if (onsets.length === 2) {
        const span = (onsets[1]?.atMs ?? 0) - (onsets[0]?.atMs ?? 0);
        expect(heartRateOf(signal)).toBe(Math.round(60_000 / span));
        return;
      }
    }
    throw new Error("No start gives exactly two onsets");
  });

  it("TL-07 counts the paced complexes of captured pulses and not the beats they suppress", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(sinusRhythm(40)));
      for (let atMs = 19_000; atMs < WINDOW_END; atMs += 600) {
        history.addPacePulse({ atMs, captured: true });
      }
    });
    const onsets = qrsOnsetsOf(signal);
    expect(onsets.some((onset) => onset.paced)).toBe(true);
    expect(heartRateOf(signal)).toBeGreaterThanOrEqual(98);
    expect(heartRateOf(signal)).toBeLessThanOrEqual(102);
  });

  it("TL-07 leaves the beats alone when the pulses did not capture", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(sinusRhythm(60)));
      for (let atMs = 19_000; atMs < WINDOW_END; atMs += 600) {
        history.addPacePulse({ atMs, captured: false });
      }
    });
    expect(qrsOnsetsOf(signal).some((onset) => onset.paced)).toBe(false);
    expect(heartRateOf(signal)).toBe(60);
  });

  it("TL-07 uses the rhythm in force in each part of a window with a rhythm change", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, quietInputs(sinusRhythm(60)));
      history.applyInputs(25_000, quietInputs(sinusRhythm(120, 25_000)));
    });
    const onsets = qrsOnsetsOf(signal);
    const early = onsets.filter((onset) => onset.atMs < 25_000);
    const late = onsets.filter((onset) => onset.atMs >= 25_000);
    expect(early.length).toBeGreaterThanOrEqual(4);
    expect(late.length).toBeGreaterThanOrEqual(9);
    expect(heartRateOf(signal)).toBeGreaterThan(80);
    expect(heartRateOf(signal)).toBeLessThan(120);
  });

  it("TL-07 has no rate for a rhythm the engine cannot schedule", () => {
    const signal = signalOf(unschedulableRhythm());
    expect(qrsOnsetsOf(signal)).toEqual([]);
    expect(heartRateOf(signal)).toBeUndefined();
  });
});
