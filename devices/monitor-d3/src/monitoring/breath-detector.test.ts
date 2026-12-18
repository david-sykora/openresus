import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";

import {
  BREATH_MAX_CATCH_UP_MS,
  BREATH_SCAN_MS,
  EXHALATION_THRESHOLD_MMHG,
  createBreathDetector,
  thresholdOf,
} from "./breath-detector.js";
import { patientWith } from "./patient.test-support.js";

/** The patient a test hands to a detector, changed while the test runs. */
interface PatientHolder {
  patient: PatientSnapshot | undefined;
}

/** The times one breath was reported with. */
interface BreathTimes {
  readonly at: number;
  readonly riseAt: number;
}

/** The patient with the sampling line on the airway. */
function breathing(etco2 = 38, rr = 12): PatientSnapshot {
  return patientWith({ attachments: { co2Line: true }, vitals: { etco2, rr } });
}

/** A patient in cardiac arrest with the sampling line on and compressions in progress. */
function compressed(rr: number): PatientSnapshot {
  return patientWith({
    attachments: { co2Line: true },
    vitals: { etco2: 18, rr },
    flags: { cprInProgress: true, cprQuality: 0.9 },
  });
}

/** Runs a detector for `ms` and returns the times of the breath ends it reported. */
function breathEnds(patient: PatientSnapshot | undefined, ms: number): readonly number[] {
  const clock = createFakeClock(0);
  const found: number[] = [];
  const detector = createBreathDetector({
    clock,
    patient: () => patient,
    onBreathEnd: (at) => found.push(at),
  });
  clock.advanceBy(ms);
  detector.dispose();
  return found;
}

describe("MonitorD3 breath detection", () => {
  it("D3-CO2-004 reports the end of each exhalation of the capnogram once: 12 breaths a minute give about one every 5 s", () => {
    const found = breathEnds(breathing(), 60_000);
    expect(found.length).toBeGreaterThanOrEqual(11);
    expect(found.length).toBeLessThanOrEqual(12);
    for (const [index, at] of found.slice(1).entries()) {
      expect(at - (found.at(index) ?? at)).toBeGreaterThan(4000);
      expect(at - (found.at(index) ?? at)).toBeLessThan(6000);
    }
    expect(new Set(found).size).toBe(found.length);
  });

  it("D3-CO2-006 OQ-2432 reports with each end the time of the rise of that exhalation: before the end, within one breath", () => {
    const clock = createFakeClock(0);
    const found: BreathTimes[] = [];
    const detector = createBreathDetector({
      clock,
      patient: () => breathing(),
      onBreathEnd: (at, riseAt) => found.push({ at, riseAt }),
    });
    clock.advanceBy(30_000);
    detector.dispose();
    expect(found.length).toBeGreaterThan(3);
    for (const { at, riseAt } of found) {
      expect(riseAt).toBeLessThan(at);
      expect(at - riseAt).toBeLessThan(5000);
    }
    for (const [index, { riseAt }] of found.slice(1).entries()) {
      expect(riseAt).toBeGreaterThan(found.at(index)?.at ?? riseAt);
    }
  });

  it("D3-CO2-004 looks every 100 ms and not further back than 10 s after a jump of the clock", () => {
    expect(BREATH_SCAN_MS).toBe(100);
    expect(BREATH_MAX_CATCH_UP_MS).toBe(10_000);
    const found = breathEnds(breathing(), 120_000);
    expect(found.every((at) => at <= 120_000)).toBe(true);
    expect(found.length).toBeGreaterThan(18);
  });

  it("D3-CO2-005 reports nothing without a sampling line, without a patient and after it is stopped", () => {
    expect(breathEnds(patientWith({ vitals: { etco2: 38, rr: 12 } }), 30_000)).toEqual([]);
    expect(breathEnds(undefined, 30_000)).toEqual([]);
    const clock = createFakeClock(0);
    const found: number[] = [];
    const source: PatientHolder = { patient: breathing() };
    const detector = createBreathDetector({
      clock,
      patient: () => source.patient,
      onBreathEnd: (at) => found.push(at),
    });
    clock.advanceBy(10_000);
    const seen = found.length;
    detector.dispose();
    clock.advanceBy(30_000);
    expect(found).toHaveLength(seen);
  });

  it("D3-CO2-007 a patient who stops breathing (rr 0) gives no breath ends, and the line taken off forgets a running exhalation", () => {
    expect(breathEnds(breathing(38, 0), 30_000)).toEqual([]);
    const clock = createFakeClock(0);
    const found: number[] = [];
    const source: PatientHolder = { patient: breathing() };
    const detector = createBreathDetector({
      clock,
      patient: () => source.patient,
      onBreathEnd: (at) => found.push(at),
    });
    clock.advanceBy(2000);
    source.patient = patientWith({ vitals: { etco2: 38, rr: 12 } });
    clock.advanceBy(10_000);
    detector.dispose();
    expect(found.filter((at) => at > 2000)).toEqual([]);
  });

  it("D3-CO2-013 D3-CO2-007 compressions without ventilation are no breaths; with ventilation only the breaths count", () => {
    expect(breathEnds(compressed(0), 60_000)).toEqual([]);
    const ventilated = breathEnds(compressed(10), 60_000);
    expect(ventilated.length).toBeGreaterThanOrEqual(9);
    expect(ventilated.length).toBeLessThanOrEqual(10);
  });

  it("D3-CO2-004 OQ-2432 the exhalation threshold is 5 mmHg, or half of a lower EtCO2, so a low EtCO2 still gives breaths", () => {
    expect(EXHALATION_THRESHOLD_MMHG).toBe(5);
    expect(thresholdOf(breathing(38))).toBe(5);
    expect(thresholdOf(breathing(8))).toBe(4);
    expect(thresholdOf(breathing(4))).toBe(2);
    expect(thresholdOf(breathing(0))).toBe(0);
    expect(breathEnds(breathing(4), 30_000).length).toBeGreaterThanOrEqual(5);
    expect(breathEnds(breathing(0), 30_000)).toEqual([]);
  });
});
