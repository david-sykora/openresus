import { describe, expect, it } from "vitest";

import { PacingOverlaySchema, sensedQrsBetween } from "@openresus/waveforms";

import { overlayOf, withPulse } from "./pacer-overlay.js";
import { deliverDue } from "./pacer-pulses.js";
import { inputAt, runningPacer, stoppedPacer } from "./pacer.test-support.js";

describe("MonitorD3 pacing overlay", () => {
  it("D3-PAC-037 there is no overlay before the first pulse", () => {
    expect(overlayOf(stoppedPacer())).toBeUndefined();
    expect(runningPacer(0, { mode: "demand", lastSensedAtMs: 0 }).overlay).toBeUndefined();
  });

  it("D3-PAC-037 the overlay has the pulse times, the set output, spikes: false and a capture threshold of 0 that the engine does not use", () => {
    const state = deliverDue(
      runningPacer(0, { mode: "fixed", output: 45, rate: 60 }),
      inputAt(2000),
      "due",
    );
    expect(state.overlay).toEqual({
      pulseTimesMs: [0, 1000, 2000],
      currentMa: 45,
      captureThresholdMa: 0,
      refractoryMs: 283,
      capturedPulseTimesMs: [],
      spikes: false,
    });
  });

  it("D3-PAC-037 the capture is recorded per pulse from the snapshot flag at the time of the pulse", () => {
    let state = runningPacer(0, { mode: "fixed", rate: 60 });
    state = deliverDue(state, inputAt(1000, true), "due");
    state = deliverDue(state, inputAt(2000, true), "due");
    state = deliverDue(state, inputAt(3000, false), "due");
    expect(state.pulses.map((pulse) => [pulse.atMs, pulse.captured])).toEqual([
      [0, false],
      [1000, true],
      [2000, true],
      [3000, false],
    ]);
    expect(state.overlay?.capturedPulseTimesMs).toEqual([1000, 2000]);
  });

  it("D3-PAC-036 the overlay gives the refractory period of the effective rate, within the range the schema accepts", () => {
    const state = runningPacer(0, { mode: "fixed", rate: 210 });
    expect(state.overlay?.refractoryMs).toBe(200);
    expect(PacingOverlaySchema.safeParse(state.overlay).success).toBe(true);
    const held = { ...state, held: true };
    expect(overlayOf(held)?.refractoryMs).toBe(288);
  });

  it("D3-PAC-037 only the pulses the sweeps can still draw stay in the history", () => {
    const pulses = [
      { atMs: 0, captured: false },
      { atMs: 25_000, captured: true },
    ];
    expect(withPulse(pulses, { atMs: 31_000, captured: false }).map((pulse) => pulse.atMs)).toEqual(
      [25_000, 31_000],
    );
  });

  it("D3-PAC-035 the sensing function senses the captured paced complex and drops the intrinsic beat that capture suppresses", () => {
    const overlay = {
      pulseTimesMs: [1000],
      currentMa: 50,
      captureThresholdMa: 0,
      refractoryMs: 250,
      capturedPulseTimesMs: [1000],
      spikes: false,
    };
    const beats = [
      { atMs: 1050, qrsMs: 90 },
      { atMs: 2000, qrsMs: 90 },
    ];
    const sensed = sensedQrsBetween({
      fromMs: 900,
      toMs: 2500,
      pacing: overlay,
      beatsBetween: (from, to) => beats.filter((beat) => beat.atMs >= from && beat.atMs < to),
    });
    expect(
      sensed.map((complex) => [complex.paced, complex.atMs >= 1000 && complex.atMs < 1100]),
    ).toEqual([
      [true, true],
      [false, false],
    ]);
  });

  it("D3-PAC-037 without capture the intrinsic beat is sensed and no paced complex is", () => {
    const overlay = {
      pulseTimesMs: [1000],
      currentMa: 50,
      captureThresholdMa: 0,
      refractoryMs: 250,
      capturedPulseTimesMs: [],
      spikes: false,
    };
    const sensed = sensedQrsBetween({
      fromMs: 900,
      toMs: 2500,
      pacing: overlay,
      beatsBetween: () => [{ atMs: 1050, qrsMs: 90 }],
    });
    expect(sensed.map((complex) => complex.paced)).toEqual([false]);
  });
});
