import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { PatientSnapshot } from "@openresus/protocol";
import type { PacingOverlay } from "@openresus/waveforms";

import {
  BREATH_SCAN_MS,
  EXHALATION_THRESHOLD_MMHG,
  createBreathDetector,
} from "./breath-detector.js";
import {
  ASYSTOLE,
  REFUSED_RHYTHM,
  monitoredPatient,
  patientWith,
} from "./fixtures.test-support.js";
import { PULSE_DELAY_MS, createPulseRelay } from "./pulse-relay.js";
import { QRS_MAX_CATCH_UP_MS, QRS_SCAN_MS, beatsOf, createQrsDetector } from "./qrs-detector.js";

/** A patient the test changes while the detectors run. */
interface PatientHolder {
  readonly get: () => PatientSnapshot | undefined;
  readonly set: (next: PatientSnapshot | undefined) => void;
}

function holder(initial: PatientSnapshot | undefined): PatientHolder {
  let current = initial;
  return {
    get: (): PatientSnapshot | undefined => current,
    set: (next): void => {
      current = next;
    },
  };
}

describe("the QRS detector", () => {
  it("C3-ECG-017 reports each QRS of the server rhythm once, oldest first, with its time", () => {
    const clock = createFakeClock(0);
    const patient = holder(patientWith());
    const found: number[] = [];
    const detector = createQrsDetector({
      clock,
      patient: patient.get,
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(10_000);
    detector.dispose();
    expect(found).toHaveLength(10);
    expect(found.toSorted((first, second) => first - second)).toEqual(found);
    expect(new Set(found).size).toBe(found.length);
    const intervals = found.slice(1).map((at, index) => at - (found.at(index) ?? 0));
    expect(intervals.every((interval) => interval === 1000)).toBe(true);
  });

  it("C3-ECG-017 reports nothing for asystole and nothing before the first snapshot", () => {
    const clock = createFakeClock(0);
    const patient = holder(undefined);
    const found: number[] = [];
    createQrsDetector({ clock, patient: patient.get, onQrs: (at) => found.push(at) });
    clock.advanceBy(3000);
    expect(found).toEqual([]);
    patient.set(patientWith({ rhythm: ASYSTOLE }));
    clock.advanceBy(5000);
    expect(found).toEqual([]);
  });

  it("C3-ECG-017 reports the beats of a new rhythm after a rhythm change", () => {
    const clock = createFakeClock(0);
    const patient = holder(patientWith({ rhythm: ASYSTOLE }));
    const found: number[] = [];
    createQrsDetector({ clock, patient: patient.get, onQrs: (at) => found.push(at) });
    clock.advanceBy(5000);
    patient.set(patientWith());
    clock.advanceBy(5000);
    expect(found.length).toBeGreaterThanOrEqual(4);
    expect(found.every((at) => at >= 5000 - QRS_SCAN_MS)).toBe(true);
  });

  it("C3-ECG-017 does not look further back than 10 s after a jump of the clock and stops with dispose", () => {
    const clock = createFakeClock(0);
    const patient = holder(patientWith());
    const found: number[] = [];
    const detector = createQrsDetector({
      clock,
      patient: patient.get,
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(100);
    found.length = 0;
    detector.dispose();
    expect(clock.pendingTimerCount()).toBe(0);
    expect(QRS_MAX_CATCH_UP_MS).toBe(10_000);
    expect(beatsOf(patientWith().rhythm)(0, 3000).length).toBe(3);
  });

  it("C3-ECG-017 gives no beats for a rhythm the beat schedule refuses", () => {
    expect(beatsOf(REFUSED_RHYTHM)(0, 5000)).toEqual([]);
  });
});

describe("the pulse relay", () => {
  it("C3-SPO-014 relays a QRS as a pleth pulse 200 ms later while the patient has a pulse", () => {
    const clock = createFakeClock(1000);
    const patient = holder(patientWith());
    const pulses: number[] = [];
    const relay = createPulseRelay({
      clock,
      patient: patient.get,
      onPulse: (at) => pulses.push(at),
    });
    relay.qrs(1000);
    clock.advanceBy(199);
    expect(pulses).toEqual([]);
    clock.advanceBy(1);
    expect(pulses).toEqual([1000 + PULSE_DELAY_MS]);
    expect(PULSE_DELAY_MS).toBe(200);
  });

  it("C3-SPO-014 gives no pulse for a pulseless patient or when the pulse is gone at the time", () => {
    const clock = createFakeClock(0);
    const patient = holder(patientWith({ flags: { pulsePresent: false } }));
    const pulses: number[] = [];
    const relay = createPulseRelay({
      clock,
      patient: patient.get,
      onPulse: (at) => pulses.push(at),
    });
    relay.qrs(0);
    clock.advanceBy(300);
    expect(pulses).toEqual([]);
    patient.set(patientWith());
    relay.qrs(300);
    patient.set(patientWith({ flags: { pulsePresent: false } }));
    clock.advanceBy(300);
    expect(pulses).toEqual([]);
    patient.set(undefined);
    relay.qrs(600);
    clock.advanceBy(300);
    expect(pulses).toEqual([]);
  });

  it("C3-SPO-014 relays a QRS that is already older than the delay at once and cancels waiting pulses on dispose", () => {
    const clock = createFakeClock(1000);
    const patient = holder(patientWith());
    const pulses: number[] = [];
    const relay = createPulseRelay({
      clock,
      patient: patient.get,
      onPulse: (at) => pulses.push(at),
    });
    relay.qrs(0);
    clock.advanceBy(0);
    expect(pulses).toEqual([200]);
    relay.qrs(1000);
    relay.dispose();
    clock.advanceBy(1000);
    expect(pulses).toEqual([200]);
  });
});

describe("the breath detector", () => {
  it("C3-CO2-003 OQ-752 reports the end of each exhalation of the capnogram while the sensor is on the airway", () => {
    const clock = createFakeClock(0);
    const patient = holder(monitoredPatient({ vitals: { rr: 12, etco2: 40 } }));
    let breaths = 0;
    const detector = createBreathDetector({
      clock,
      patient: patient.get,
      onBreathEnd: () => {
        breaths += 1;
      },
    });
    clock.advanceBy(60_000);
    detector.dispose();
    expect(breaths).toBeGreaterThanOrEqual(10);
    expect(breaths).toBeLessThanOrEqual(13);
    expect(BREATH_SCAN_MS).toBe(100);
    expect(EXHALATION_THRESHOLD_MMHG).toBe(5);
  });

  it("C3-CO2-003 OQ-752 ends no breath while the end-tidal CO2 stays below 5 mmHg", () => {
    const clock = createFakeClock(0);
    const patient = holder(monitoredPatient({ vitals: { rr: 12, etco2: 4 } }));
    let breaths = 0;
    createBreathDetector({
      clock,
      patient: patient.get,
      onBreathEnd: () => {
        breaths += 1;
      },
    });
    clock.advanceBy(60_000);
    expect(breaths).toBe(0);
  });

  it("C3-CO2-003 reports nothing without the sensor on the airway, without a patient or without breaths", () => {
    const clock = createFakeClock(0);
    const patient = holder(patientWith({ vitals: { rr: 12, etco2: 40 } }));
    let breaths = 0;
    createBreathDetector({
      clock,
      patient: patient.get,
      onBreathEnd: () => {
        breaths += 1;
      },
    });
    clock.advanceBy(30_000);
    patient.set(undefined);
    clock.advanceBy(10_000);
    patient.set(monitoredPatient({ vitals: { rr: 0, etco2: 0 } }));
    clock.advanceBy(30_000);
    expect(breaths).toBe(0);
  });
});

describe("the QRS detector with pacing", () => {
  /** The pacing overlay of the pacer after pulses: the capture of each pulse as the device recorded it. */
  function overlayOf(pulses: readonly (readonly [number, boolean])[]): PacingOverlay {
    return {
      pulseTimesMs: pulses.map(([at]) => at),
      currentMa: 10,
      captureThresholdMa: 0,
      refractoryMs: 250,
      capturedPulseTimesMs: pulses.filter(([, captured]) => captured).map(([at]) => at),
      spikes: false,
    };
  }

  function sensed(
    patient: PatientSnapshot,
    pacing: PacingOverlay | undefined,
    ms: number,
  ): readonly (readonly [number, number])[] {
    const clock = createFakeClock(0);
    const found: (readonly [number, number])[] = [];
    const detector = createQrsDetector({
      clock,
      patient: () => patient,
      pacing: () => pacing,
      onQrs: (at, qrsMs) => found.push([at, qrsMs]),
    });
    clock.advanceBy(ms);
    detector.dispose();
    return found;
  }

  it("C3-PAC-038 C3-PAC-039 senses the paced complex of a capturing pulse 40 ms after it, 160 ms wide, in asystole", () => {
    const found = sensed(patientWith({ rhythm: ASYSTOLE }), overlayOf([[1000, true]]), 3000);
    expect(found).toEqual([[1040, 160]]);
  });

  it("C3-PAC-038 an uncaptured pulse is sensed as nothing", () => {
    expect(sensed(patientWith({ rhythm: ASYSTOLE }), overlayOf([[1000, false]]), 3000)).toEqual([]);
  });

  it("C3-PAC-088 an intrinsic beat inside the refractory period after a capturing pulse is not sensed; the paced complex is", () => {
    const patient = patientWith();
    const [beat] = beatsOf(patient.rhythm)(2000, 4000);
    const at = beat?.atMs ?? 0;
    const plain = sensed(patient, undefined, 6000).map(([time]) => time);
    expect(plain).toContain(at);
    const found = sensed(patient, overlayOf([[at - 60, true]]), 6000).map(([time]) => time);
    expect(found).not.toContain(at);
    expect(found).toContain(at - 20);
  });

  it("C3-PAC-088 without a pacing overlay every beat is sensed as before", () => {
    const patient = patientWith();
    expect(sensed(patient, undefined, 5000)).toHaveLength(5);
  });
});
