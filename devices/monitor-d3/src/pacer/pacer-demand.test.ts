import { describe, expect, it } from "vitest";

import { deliverDue } from "./pacer-pulses.js";
import { complexSensed, startPacing } from "./pacer-step.js";
import { pulseDueMs } from "./pacer-timing.js";
import { inputAt, runningPacer, stoppedPacer } from "./pacer.test-support.js";

import type { PacerState } from "./pacer-model.js";

/** A Demand pacer at 60 ppm (an escape interval of 1000 ms) that started at a time with no QRS sensed. */
function demandAt60(startMs: number, overrides: Partial<PacerState> = {}): PacerState {
  return runningPacer(startMs, { mode: "demand", rate: 60, ...overrides });
}

describe("MonitorD3 demand pacing", () => {
  it("D3-PAC-032 with no QRS sensed the first pulse is delivered at the start", () => {
    expect(demandAt60(2000).pulses.map((pulse) => pulse.atMs)).toEqual([2000]);
  });

  it("D3-PAC-032 at the start the first pulse is due one escape interval after the last sensed QRS", () => {
    const stopped = stoppedPacer({ mode: "demand", rate: 60, lastSensedAtMs: 1800 });
    const started = startPacing(stopped, inputAt(2000)).state;
    expect(started.pulses).toEqual([]);
    expect(pulseDueMs(started)).toBe(2800);
  });

  it("D3-PAC-032 at the start the first pulse is delivered at once when that time has already passed", () => {
    const stopped = stoppedPacer({ mode: "demand", rate: 60, lastSensedAtMs: 500 });
    const started = startPacing(stopped, inputAt(2000)).state;
    expect(started.pulses.map((pulse) => pulse.atMs)).toEqual([2000]);
  });

  it("D3-PAC-032 a sensed QRS restarts the escape interval, so no pulse is delivered while the sensed rate is above the set rate", () => {
    let state = demandAt60(0);
    for (const onset of [900, 1800, 2700, 3600]) {
      state = complexSensed(state, { atMs: onset, qrsMs: 90, paced: false }).state;
      state = deliverDue(state, inputAt(onset + 95), "due");
    }
    expect(state.pulses.map((pulse) => pulse.atMs)).toEqual([0]);
    expect(pulseDueMs(state)).toBe(4600);
  });

  it("D3-PAC-032 below the set rate pulses fill the gap: an escape interval after the last QRS", () => {
    let state = demandAt60(0);
    state = complexSensed(state, { atMs: 1500, qrsMs: 90, paced: false }).state;
    state = deliverDue(state, inputAt(2400), "due");
    expect(state.pulses.map((pulse) => pulse.atMs)).toEqual([0, 2500].slice(0, 1));
    state = deliverDue(state, inputAt(2600), "due");
    expect(state.pulses.map((pulse) => pulse.atMs)).toEqual([0, 2500]);
    state = deliverDue(state, inputAt(3600), "due");
    expect(state.pulses.map((pulse) => pulse.atMs)).toEqual([0, 2500, 3500]);
  });

  it("D3-PAC-035 a captured paced complex does not restart the escape interval", () => {
    const state = demandAt60(0);
    const after = complexSensed(state, { atMs: 40, qrsMs: 120, paced: true }).state;
    expect(after.lastSensedAtMs).toBeUndefined();
    expect(pulseDueMs(after)).toBe(1000);
    expect(after.rwavePeaks).toEqual([]);
  });

  it("D3-PAC-035 a QRS is not sensed without a valid cable ECG", () => {
    const state = stoppedPacer({}, { cable: true, pads: true, ecgValid: false });
    expect(complexSensed(state, { atMs: 100, qrsMs: 90, paced: false }).state).toBe(state);
  });

  it("D3-PAC-032 a QRS is tracked while pacing is stopped, so the first pulse after the start counts it", () => {
    const stopped = complexSensed(stoppedPacer({ mode: "demand", rate: 60 }), {
      atMs: 1900,
      qrsMs: 90,
      paced: false,
    }).state;
    expect(stopped.lastSensedAtMs).toBe(1900);
  });

  it("D3-PAC-032 Fixed Mode delivers its pulses whatever the QRS: the sensed QRS never moves them", () => {
    let state = runningPacer(0, { mode: "fixed", rate: 60 });
    state = complexSensed(state, { atMs: 600, qrsMs: 90, paced: false }).state;
    state = deliverDue(state, inputAt(1100), "due");
    expect(state.pulses.map((pulse) => pulse.atMs)).toEqual([0, 1000]);
  });
});
