import { describe, expect, it } from "vitest";

import { NO_ECG_PATHOLOGY } from "@openresus/protocol";

import { createSignalHistory } from "./signal-history.js";
import { TwelveLeadError } from "./twelve-lead-error.js";
import {
  FIXTURE_HISTORY_OPTIONS,
  frozenSignal,
  inferiorStemi,
  quietInputs,
  sinusRhythm,
  steadySignal,
} from "./twelve-lead-fixtures.js";

import type { TwelveLeadInputs } from "./twelve-lead-types.js";

const RHYTHM = sinusRhythm(60);
const INPUTS = quietInputs(RHYTHM);
const WINDOW_START = 20_000;
const WINDOW_END = 30_000;

function notCovered(action: () => unknown): void {
  expect(action).toThrow(TwelveLeadError);
  try {
    action();
  } catch (error: unknown) {
    expect(error instanceof TwelveLeadError ? error.code : undefined).toBe("WINDOW_NOT_COVERED");
  }
}

describe("signal history retention", () => {
  it("keeps at least 60 000 ms: 60 000 is accepted", () => {
    expect(() =>
      createSignalHistory({ ...FIXTURE_HISTORY_OPTIONS, retentionMs: 60_000 }),
    ).not.toThrow();
  });

  it("refuses less than 60 000 ms and a retention that is not a number", () => {
    for (const retentionMs of [59_999, 0, -1, Number.NaN]) {
      expect(() => createSignalHistory({ ...FIXTURE_HISTORY_OPTIONS, retentionMs })).toThrow(
        TwelveLeadError,
      );
    }
    try {
      createSignalHistory({ ...FIXTURE_HISTORY_OPTIONS, retentionMs: 59_999 });
    } catch (error: unknown) {
      expect(error instanceof TwelveLeadError ? error.code : undefined).toBe("INVALID_RETENTION");
    }
  });
});

describe("signal history segments", () => {
  it("merges consecutive identical inputs, also when they arrive as new objects", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      history.applyInputs(1000, structuredClone(INPUTS));
      history.applyInputs(5000, {
        ...structuredClone(INPUTS),
        ecgPathology: { ...NO_ECG_PATHOLOGY },
      });
    });
    expect(signal.segments).toHaveLength(1);
    expect(signal.segments[0]).toMatchObject({ fromMs: WINDOW_START, toMs: WINDOW_END });
  });

  it("starts a segment for every changed input", () => {
    const changes: readonly TwelveLeadInputs[] = [
      { ...INPUTS, rhythm: sinusRhythm(90, 24_000) },
      { ...INPUTS, ecgPathology: inferiorStemi(24_000) },
      { ...INPUTS, cpr: { inProgress: true, quality: 0.5 } },
      { ...INPUTS, cpr: { inProgress: false, quality: 0.5 } },
      { ...INPUTS, motion: true },
      { ...INPUTS, ecgNoise: true },
      { ...INPUTS, ecgLeads: { set: "twelveLead", off: ["V1"] } },
    ];
    for (const changed of changes) {
      const signal = frozenSignal((history) => {
        history.applyInputs(0, INPUTS);
        history.applyInputs(24_000, changed);
      });
      expect(signal.segments.map((segment) => [segment.fromMs, segment.toMs])).toEqual([
        [20_000, 24_000],
        [24_000, 30_000],
      ]);
    }
  });

  it("clips the segments to the window and drops those outside", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      history.applyInputs(10_000, { ...INPUTS, motion: true });
      history.applyInputs(25_000, INPUTS);
      history.applyInputs(WINDOW_END, { ...INPUTS, ecgNoise: true });
    });
    expect(
      signal.segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]),
    ).toEqual([
      [20_000, 25_000, true],
      [25_000, 30_000, false],
    ]);
  });

  it("treats a time before the latest segment's start as that start", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      history.applyInputs(25_000, { ...INPUTS, motion: true });
      history.applyInputs(24_000, { ...INPUTS, ecgNoise: true });
    });
    expect(
      signal.segments.map((segment) => [
        segment.fromMs,
        segment.toMs,
        segment.motion,
        segment.ecgNoise,
      ]),
    ).toEqual([
      [20_000, 25_000, false, false],
      [25_000, 30_000, false, true],
    ]);
  });

  it("lets a second input at the same time replace the first, and merges it into the segment before when equal", () => {
    const replaced = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      history.applyInputs(25_000, { ...INPUTS, motion: true });
      history.applyInputs(25_000, { ...INPUTS, ecgNoise: true });
    });
    expect(replaced.segments).toHaveLength(2);
    expect(replaced.segments[1]).toMatchObject({ motion: false, ecgNoise: true });
    const merged = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      history.applyInputs(25_000, { ...INPUTS, motion: true });
      history.applyInputs(25_000, INPUTS);
    });
    expect(merged.segments).toHaveLength(1);
  });

  it("starts a segment when the refractory period changes and keeps it for later inputs", () => {
    const signal = frozenSignal((history) => {
      history.setRefractoryMs(0, 200);
      history.applyInputs(0, INPUTS);
      history.setRefractoryMs(24_000, 250);
      history.setRefractoryMs(24_500, 250);
      history.applyInputs(26_000, { ...INPUTS, motion: true });
    });
    expect(signal.segments.map((segment) => [segment.fromMs, segment.refractoryMs])).toEqual([
      [20_000, 200],
      [24_000, 250],
      [26_000, 250],
    ]);
  });

  it("gives the first segment the refractory period that was set before any input", () => {
    const signal = frozenSignal((history) => {
      history.setRefractoryMs(1000, 220);
      history.applyInputs(2000, INPUTS);
    });
    expect(signal.segments[0]?.refractoryMs).toBe(220);
  });

  it("leaves the refractory period out of a segment that has none", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
    });
    expect(signal.segments[0]).not.toHaveProperty("refractoryMs");
  });

  it("carries the device's values in the signal", () => {
    const history = createSignalHistory({
      retentionMs: 60_000,
      mainsHz: 60,
      cprRateCpm: 100,
      motionIntensity: 0.25,
      mainsAmplitudeMv: 0.1,
    });
    history.applyInputs(0, INPUTS);
    expect(history.freeze(1000)).toMatchObject({
      mainsHz: 60,
      cprRateCpm: 100,
      motionIntensity: 0.25,
      mainsAmplitudeMv: 0.1,
    });
  });
});

describe("signal history pulses, shocks and lead-off intervals", () => {
  it("keeps pulses from 2 000 ms before the window to its end, oldest first", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      for (const atMs of [29_999, 18_000, 17_999, 30_000, 22_000]) {
        history.addPacePulse({ atMs, captured: atMs === 22_000 });
      }
    });
    expect(signal.pulses).toEqual([
      { atMs: 18_000, captured: false },
      { atMs: 22_000, captured: true },
      { atMs: 29_999, captured: false },
    ]);
  });

  it("keeps shocks from 10 000 ms before the window to its end, oldest first", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      for (const atMs of [25_000, 10_000, 9_999, 30_000, 15_000]) {
        history.addShock(atMs);
      }
    });
    expect(signal.shockTimesMs).toEqual([10_000, 15_000, 25_000]);
  });

  it("gives lead-off intervals clipped to the window, one interval over several changes", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      history.setLeadsOff(10_000, ["V4", "V1"]);
      history.setLeadsOff(24_000, ["V4", "V2"]);
      history.setLeadsOff(27_000, []);
    });
    expect(signal.leadsOff).toEqual([
      { lead: "V1", fromMs: 20_000, toMs: 24_000 },
      { lead: "V2", fromMs: 24_000, toMs: 27_000 },
      { lead: "V4", fromMs: 20_000, toMs: 27_000 },
    ]);
  });

  it("ignores a lead-off call that changes nothing and lets one at the same time replace the last", () => {
    const signal = frozenSignal((history) => {
      history.applyInputs(0, INPUTS);
      history.setLeadsOff(1000, []);
      history.setLeadsOff(21_000, ["V3"]);
      history.setLeadsOff(22_000, ["V3", "V3"]);
      history.setLeadsOff(23_000, ["V5"]);
      history.setLeadsOff(22_500, ["V6"]);
    });
    expect(signal.leadsOff).toEqual([
      { lead: "V3", fromMs: 21_000, toMs: 23_000 },
      { lead: "V6", fromMs: 23_000, toMs: 30_000 },
    ]);
  });

  it("has no lead-off interval before the first call", () => {
    expect(steadySignal(INPUTS).leadsOff).toEqual([]);
  });
});

describe("signal history freeze and prune", () => {
  it("refuses a window the history does not cover", () => {
    const history = createSignalHistory(FIXTURE_HISTORY_OPTIONS);
    notCovered(() => history.freeze(0));
    history.applyInputs(5000, INPUTS);
    notCovered(() => history.freeze(4999));
    expect(history.freeze(5000).segments).toHaveLength(1);
  });

  it("prune drops what ended before the cut and keeps the segment in force at it", () => {
    const history = createSignalHistory(FIXTURE_HISTORY_OPTIONS);
    history.applyInputs(0, INPUTS);
    history.applyInputs(10_000, { ...INPUTS, motion: true });
    history.applyInputs(50_000, INPUTS);
    history.prune(75_000);
    // The cut is 15 000 ms and the segment from 10 000 ms is in force there.
    notCovered(() => history.freeze(14_999));
    expect(
      history
        .freeze(15_000)
        .segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]),
    ).toEqual([[15_000, 25_000, true]]);
    expect(
      history
        .freeze(45_000)
        .segments.map((segment) => [segment.fromMs, segment.toMs, segment.motion]),
    ).toEqual([
      [45_000, 50_000, true],
      [50_000, 55_000, false],
    ]);
  });

  it("prune keeps the pulses, shocks and lead-off change the windows after the cut need", () => {
    const history = createSignalHistory(FIXTURE_HISTORY_OPTIONS);
    history.applyInputs(0, INPUTS);
    history.addPacePulse({ atMs: 12_999, captured: true });
    history.addPacePulse({ atMs: 13_000, captured: false });
    history.addShock(4_999);
    history.addShock(5_000);
    history.setLeadsOff(1000, ["V1"]);
    history.setLeadsOff(14_000, ["V2"]);
    history.setLeadsOff(16_000, []);
    history.prune(75_000);
    const signal = history.freeze(15_000);
    expect(signal.pulses).toEqual([{ atMs: 13_000, captured: false }]);
    expect(signal.shockTimesMs).toEqual([5_000]);
    expect(signal.leadsOff).toEqual([{ lead: "V2", fromMs: 15_000, toMs: 16_000 }]);
  });

  it("prune of a history younger than its retention changes nothing, and of an empty one is allowed", () => {
    const history = createSignalHistory(FIXTURE_HISTORY_OPTIONS);
    history.prune(1000);
    history.applyInputs(5000, INPUTS);
    history.prune(6000);
    expect(history.freeze(5000).segments).toHaveLength(1);
    notCovered(() => history.freeze(4999));
  });
});
