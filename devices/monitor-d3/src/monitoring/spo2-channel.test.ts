import { describe, expect, it } from "vitest";

import { gateOnAt } from "./gate.js";
import { patientWith } from "./patient.test-support.js";
import {
  FRESH_SPO2,
  NO_SPO2_LOOK,
  PLETH_START_MS,
  PR_MAX_BPM,
  PR_MIN_BPM,
  SPO2_SAMPLE_MS,
  advanceSpo2,
  onPulse,
  plethRunning,
  spo2Deadline,
  spo2LookOf,
} from "./spo2-channel.js";

import type { Spo2Channel, Spo2Look } from "./spo2-channel.js";
import type { Spo2Settings } from "./spo2-settings.js";

const MED: Spo2Settings = { sweepMmPerS: 25, sensitivity: "med", nibpSimul: false };
const HIGH: Spo2Settings = { ...MED, sensitivity: "high" };
const LOW: Spo2Settings = { ...MED, sensitivity: "low" };

/** A probe on a patient with a pulse, SpO2 97 %, PR 72 and a perfusion index of 4 %. */
const ON: Spo2Look = {
  probeOn: true,
  spo2: 97,
  hr: 72,
  perfusionIndex: 4,
  motion: false,
  pulsePresent: true,
};

/** Runs the channel once per second from `fromMs` to `toMs` (both included) with a look and the settings. */
function run(
  state: Spo2Channel,
  look: Spo2Look,
  settings: Spo2Settings,
  fromMs: number,
  toMs: number,
): Spo2Channel {
  let next = state;
  for (let at = fromMs; at <= toMs; at += SPO2_SAMPLE_MS) {
    next = advanceSpo2(next, look, settings, at);
  }
  return next;
}

describe("MonitorD3 SpO2 and PR channel", () => {
  it.each([
    ["high", HIGH, 7000],
    ["med", MED, 9000],
    ["low", LOW, 11_000],
  ] as const)(
    "D3-SPO-003 D3-SPO-004 with Sensitivity %s the values show when the averaging time has passed since the probe went on, one second earlier there is none",
    (_name, settings, averagingMs) => {
      const before = run(FRESH_SPO2, ON, settings, 1000, 1000 + averagingMs - SPO2_SAMPLE_MS);
      expect(before.spo2).toBeUndefined();
      expect(before.pr).toBeUndefined();
      const at = advanceSpo2(before, ON, settings, 1000 + averagingMs);
      expect(at.spo2).toBe(97);
      expect(at.pr).toBe(72);
    },
  );

  it("D3-SPO-003 OQ-2435 each value is the mean of the samples of the averaging time, rounded, redrawn every second", () => {
    let state = run(FRESH_SPO2, { ...ON, spo2: 90, hr: 60 }, HIGH, 0, 3000);
    state = run(state, { ...ON, spo2: 96, hr: 70 }, HIGH, 4000, 7000);
    expect(state.spo2).toBe(Math.round((90 * 3 + 96 * 4) / 7));
    expect(state.pr).toBe(Math.round((60 * 3 + 70 * 4) / 7));
    state = advanceSpo2(state, { ...ON, spo2: 96, hr: 70 }, HIGH, 8000);
    expect(state.spo2).toBe(Math.round((90 * 2 + 96 * 5) / 7));
  });

  it("D3-SPO-003 a value between two samples stays: nothing is redrawn before the next whole second after the probe went on", () => {
    const state = run(FRESH_SPO2, ON, HIGH, 0, 7000);
    expect(advanceSpo2(state, { ...ON, spo2: 80 }, HIGH, 7999).spo2).toBe(97);
    expect(advanceSpo2(state, { ...ON, spo2: 80 }, HIGH, 8000).spo2).toBeLessThan(97);
  });

  it.each([
    [PR_MIN_BPM - 1, undefined],
    [PR_MIN_BPM, PR_MIN_BPM],
    [PR_MAX_BPM, PR_MAX_BPM],
    [PR_MAX_BPM + 1, undefined],
  ] as const)(
    "D3-SPO-003 PR %s bpm shows %s: no value outside 20 to 300 bpm, and SpO2 keeps its value",
    (hr, shown) => {
      const state = run(FRESH_SPO2, { ...ON, hr }, HIGH, 0, 7000);
      expect(state.pr).toBe(shown);
      expect(state.spo2).toBe(97);
    },
  );

  it("D3-SPO-004 the pleth starts 2 s after the probe is put on: 1999 ms no, 2000 ms yes", () => {
    expect(PLETH_START_MS).toBe(2000);
    let state = advanceSpo2(FRESH_SPO2, ON, MED, 5000);
    state = advanceSpo2(state, ON, MED, 6999);
    expect(plethRunning(state, 6999)).toBe(false);
    expect(spo2Deadline(state, 6999)).toBe(7000);
    state = advanceSpo2(state, ON, MED, 7000);
    expect(plethRunning(state, 7000)).toBe(true);
    expect(gateOnAt(state.gate, 6999)).toBe(false);
    expect(gateOnAt(state.gate, 7000)).toBe(true);
  });

  it("D3-SPO-005 the probe off: no values, an empty bar, the flat pleth; the condition is on also with no probe since switch-on", () => {
    expect(FRESH_SPO2.signal.probeOn).toBe(false);
    let state = run(FRESH_SPO2, ON, MED, 0, 9000);
    state = onPulse(state, ON);
    expect(state.spo2).toBe(97);
    expect(state.barPercent).toBe(4);
    state = advanceSpo2(state, { ...ON, probeOn: false }, MED, 9500);
    expect(state.spo2).toBeUndefined();
    expect(state.pr).toBeUndefined();
    expect(state.barPercent).toBe(0);
    expect(state.signal.probeOn).toBe(false);
    expect(gateOnAt(state.gate, 9500)).toBe(false);
    expect(gateOnAt(state.gate, 9499)).toBe(true);
    expect(spo2Deadline(state, 9500)).toBeUndefined();
  });

  it("D3-SPO-005 putting the probe on again starts the averaging time again", () => {
    let state = run(FRESH_SPO2, ON, HIGH, 0, 7000);
    state = advanceSpo2(state, { ...ON, probeOn: false }, HIGH, 7500);
    state = run(state, ON, HIGH, 10_000, 16_000);
    expect(state.spo2).toBeUndefined();
    expect(advanceSpo2(state, ON, HIGH, 17_000).spo2).toBe(97);
  });

  it("D3-SPO-006 no pulse with the probe on: the pleth is flat at once and the values blank once the averaging time has passed without a pulse", () => {
    let state = run(FRESH_SPO2, ON, HIGH, 0, 7000);
    const noPulse: Spo2Look = { ...ON, pulsePresent: false, spo2: null };
    state = advanceSpo2(state, noPulse, HIGH, 7200);
    expect(plethRunning(state, 7200)).toBe(false);
    expect(gateOnAt(state.gate, 7200)).toBe(false);
    state = run(state, noPulse, HIGH, 8000, 13_000);
    expect(state.spo2).toBe(97);
    state = advanceSpo2(state, noPulse, HIGH, 14_000);
    expect(state.spo2).toBeUndefined();
    expect(state.pr).toBeUndefined();
  });

  it("D3-SPO-006 a null SpO2 is no pulse for the pleth too, even with the flag set", () => {
    const state = advanceSpo2(
      advanceSpo2(FRESH_SPO2, { ...ON, spo2: null }, MED, 0),
      { ...ON, spo2: null },
      MED,
      3000,
    );
    expect(plethRunning(state, 3000)).toBe(false);
  });

  it("D3-SPO-006 the values return with the next sample once the pulse is back and the averaging time since the probe is over", () => {
    const noPulse: Spo2Look = { ...ON, pulsePresent: false, spo2: null };
    let state = run(FRESH_SPO2, ON, HIGH, 0, 7000);
    state = run(state, noPulse, HIGH, 8000, 14_000);
    expect(state.spo2).toBeUndefined();
    state = advanceSpo2(state, ON, HIGH, 15_000);
    expect(state.spo2).toBe(97);
    expect(state.spo2Since).toBe(15_000);
  });

  it("D3-SPO-011 the bar follows the perfusion index of the last pulse: 0, 5, 10 and 12 percent; empty while SpO2 has no value", () => {
    const early = onPulse(run(FRESH_SPO2, ON, MED, 0, 3000), ON);
    expect(early.barPercent).toBe(0);
    const state = run(FRESH_SPO2, ON, MED, 0, 9000);
    expect(onPulse(state, { ...ON, perfusionIndex: 0 }).barPercent).toBe(0);
    expect(onPulse(state, { ...ON, perfusionIndex: 5 }).barPercent).toBe(5);
    expect(onPulse(state, { ...ON, perfusionIndex: 10 }).barPercent).toBe(10);
    expect(onPulse(state, { ...ON, perfusionIndex: 12 }).barPercent).toBe(12);
    expect(onPulse(state, { ...ON, perfusionIndex: null }).barPercent).toBe(0);
  });

  it("D3-SPO-011 the bar keeps its height between pulses and is emptied when the values go", () => {
    const state = onPulse(run(FRESH_SPO2, ON, HIGH, 0, 7000), { ...ON, perfusionIndex: 6 });
    expect(advanceSpo2(state, { ...ON, perfusionIndex: 1 }, HIGH, 7500).barPercent).toBe(6);
    const gone = run(state, { ...ON, pulsePresent: false, spo2: null }, HIGH, 8000, 15_000);
    expect(gone.barPercent).toBe(0);
  });

  it("D3-SPO-021 OQ-2435 a change of Sensitivity applies from the next sample: Low to High makes the values show earlier, no sooner than the next second", () => {
    let state = run(FRESH_SPO2, ON, LOW, 0, 6000);
    expect(state.spo2).toBeUndefined();
    state = advanceSpo2(state, ON, HIGH, 6500);
    expect(state.spo2).toBeUndefined();
    state = advanceSpo2(state, ON, HIGH, 7000);
    expect(state.spo2).toBe(97);
  });

  it("D3-SPO-003 the facts of the signal are the ones of the last look: motion, perfusion index and pulse", () => {
    const state = advanceSpo2(FRESH_SPO2, { ...ON, motion: true, perfusionIndex: 0.29 }, MED, 0);
    expect(state.signal).toMatchObject({ motion: true, perfusionIndex: 0.29, probeOn: true });
  });

  it("D3-SPO-003 the next change is the next whole second of the probe-on grid and, before 2 s, the pleth start", () => {
    const state = advanceSpo2(FRESH_SPO2, ON, MED, 500);
    expect(spo2Deadline(state, 500)).toBe(1500);
    expect(spo2Deadline(advanceSpo2(state, ON, MED, 1500), 1500)).toBe(2500);
    expect(spo2Deadline(advanceSpo2(state, ON, MED, 2500), 2500)).toBe(3500);
  });

  it("D3-SPO-001 the look of a patient takes the probe, SpO2, hr, perfusion index, motion and pulse from the snapshot; no patient is no probe", () => {
    expect(spo2LookOf(undefined)).toBe(NO_SPO2_LOOK);
    const patient = patientWith({
      attachments: { spo2Probe: true },
      vitals: { spo2: 91, hr: 55, perfusionIndex: 1.5 },
      flags: { motion: true },
    });
    expect(spo2LookOf(patient)).toEqual({
      probeOn: true,
      spo2: 91,
      hr: 55,
      perfusionIndex: 1.5,
      motion: true,
      pulsePresent: true,
    });
  });
});
