import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";

import { REFUSED_RHYTHM, SINUS_60, monitoredPatient } from "../patient.test-support.js";
import { createBreathDetector } from "./breath-detector.js";
import { PULSE_DELAY_MS, createPulseRelay } from "./pulse-relay.js";
import { QRS_MAX_CATCH_UP_MS, QRS_SCAN_MS, beatsOf, createQrsDetector } from "./qrs-detector.js";

/** The patient a test hands to a detector, changed while the test runs. */
interface PatientHolder {
  patient: PatientSnapshot | undefined;
}

describe("MonitorB8 QRS detector", () => {
  it("B8-ECG-021 reports each QRS of the server rhythm once, with the time of its onset", () => {
    const clock = createFakeClock(0);
    const found: number[] = [];
    const detector = createQrsDetector({
      clock,
      patient: () => monitoredPatient(),
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(10_000);
    detector.dispose();
    expect(found.length).toBeGreaterThanOrEqual(9);
    expect(found.length).toBeLessThanOrEqual(10);
    expect(new Set(found).size).toBe(found.length);
    const intervals = found.slice(1).map((at, index) => at - (found.at(index) ?? at));
    for (const interval of intervals) {
      expect(interval).toBeGreaterThan(900);
      expect(interval).toBeLessThan(1100);
    }
    expect(found).toEqual(found.toSorted((left, right) => left - right));
  });

  it("B8-ECG-021 looks every 50 ms and not further back than 10 s after a jump of the clock", () => {
    expect(QRS_SCAN_MS).toBe(50);
    const clock = createFakeClock(0);
    const found: number[] = [];
    const detector = createQrsDetector({
      clock,
      patient: () => monitoredPatient(),
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(60_000);
    detector.dispose();
    expect(found.every((at) => at <= 60_000)).toBe(true);
    expect(QRS_MAX_CATCH_UP_MS).toBe(10_000);
  });

  it("B8-ECG-021 reports nothing without a patient and nothing after it is stopped", () => {
    const clock = createFakeClock(0);
    const found: number[] = [];
    const source: PatientHolder = { patient: undefined };
    const detector = createQrsDetector({
      clock,
      patient: () => source.patient,
      onQrs: (at) => found.push(at),
    });
    clock.advanceBy(3000);
    expect(found).toEqual([]);
    source.patient = monitoredPatient();
    clock.advanceBy(3000);
    const count = found.length;
    expect(count).toBeGreaterThan(0);
    detector.dispose();
    clock.advanceBy(3000);
    expect(found).toHaveLength(count);
  });

  it("B8-ECG-021 a rhythm that cannot be scheduled has no beats", () => {
    expect(beatsOf(REFUSED_RHYTHM)(0, 10_000)).toEqual([]);
    expect(beatsOf(SINUS_60)(0, 10_000).length).toBeGreaterThan(8);
  });
});

describe("MonitorB8 pulse relay", () => {
  it("B8-SPO-007 OQ-1437 a pleth pulse follows each QRS by 200 ms while the patient has a pulse", () => {
    const clock = createFakeClock(1000);
    const pulses: number[] = [];
    const relay = createPulseRelay({
      clock,
      patient: () => monitoredPatient(),
      onPulse: (at) => pulses.push(at),
    });
    relay.qrs(1000);
    clock.advanceBy(PULSE_DELAY_MS - 1);
    expect(pulses).toEqual([]);
    clock.advanceBy(1);
    expect(pulses).toEqual([1000 + PULSE_DELAY_MS]);
  });

  it("B8-SPO-007 a pulseless patient has no pleth pulse and a QRS in the past gives its pulse at once", () => {
    const clock = createFakeClock(5000);
    const pulses: number[] = [];
    let flags = { pulsePresent: false };
    const relay = createPulseRelay({
      clock,
      patient: () => monitoredPatient({ flags }),
      onPulse: (at) => pulses.push(at),
    });
    relay.qrs(4000);
    clock.advanceBy(10);
    expect(pulses).toEqual([]);
    flags = { pulsePresent: true };
    relay.qrs(4000);
    clock.advanceBy(10);
    expect(pulses).toEqual([4200]);
  });

  it("B8-SPO-007 stopping the relay cancels the pulses that wait", () => {
    const clock = createFakeClock(0);
    const pulses: number[] = [];
    const relay = createPulseRelay({
      clock,
      patient: () => monitoredPatient(),
      onPulse: (at) => pulses.push(at),
    });
    relay.qrs(0);
    relay.dispose();
    clock.advanceBy(1000);
    expect(pulses).toEqual([]);
  });
});

describe("MonitorB8 breath detector", () => {
  it("B8-CO2-003 B8-CO2-004 OQ-1441 reports the end of each exhalation while the sampling line is on: about one per breath", () => {
    const clock = createFakeClock(0);
    let ends = 0;
    const detector = createBreathDetector({
      clock,
      patient: () => monitoredPatient(),
      onBreathEnd: () => {
        ends += 1;
      },
    });
    clock.advanceBy(60_000);
    detector.dispose();
    expect(ends).toBeGreaterThanOrEqual(10);
    expect(ends).toBeLessThanOrEqual(13);
  });

  it("B8-CO2-008 reports nothing without a line or without a patient, and nothing with a respiratory rate of 0", () => {
    const clock = createFakeClock(0);
    let ends = 0;
    let patient: PatientSnapshot | undefined = monitoredPatient({
      attachments: { co2Line: false },
    });
    const detector = createBreathDetector({
      clock,
      patient: () => patient,
      onBreathEnd: () => {
        ends += 1;
      },
    });
    clock.advanceBy(30_000);
    patient = undefined;
    clock.advanceBy(30_000);
    patient = monitoredPatient({ vitals: { rr: 0 } });
    clock.advanceBy(30_000);
    detector.dispose();
    expect(ends).toBe(0);
  });

  it("B8-CO2-005 B8-ALM-033 a chest compression is no breath: compressions alone report nothing, and breaths during them are reported as without them", () => {
    const clock = createFakeClock(0);
    const compressions = { cprInProgress: true, cprQuality: 0.8 };
    let patient = monitoredPatient({ flags: compressions, vitals: { rr: 0, etco2: 18 } });
    let ends = 0;
    const detector = createBreathDetector({
      clock,
      patient: () => patient,
      onBreathEnd: () => {
        ends += 1;
      },
    });
    clock.advanceBy(30_000);
    expect(ends).toBe(0);
    patient = monitoredPatient({ flags: compressions });
    clock.advanceBy(60_000);
    detector.dispose();
    expect(ends).toBeGreaterThanOrEqual(10);
    expect(ends).toBeLessThanOrEqual(13);
  });
});
