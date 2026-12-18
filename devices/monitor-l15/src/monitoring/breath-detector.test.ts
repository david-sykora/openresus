import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";
import type { FakeClock } from "@openresus/kernel";
import type { PatientSnapshot } from "@openresus/protocol";

import { patientWith } from "../screen/patient.test-support.js";
import { createBreathDetector } from "./breath-detector.js";

import type { DetectedBreath } from "./breath-detector.js";

interface Rig {
  readonly clock: FakeClock;
  readonly breaths: DetectedBreath[];
  readonly dispose: () => void;
}

function rig(patient: () => PatientSnapshot | undefined): Rig {
  const clock = createFakeClock(10_000);
  const breaths: DetectedBreath[] = [];
  const detector = createBreathDetector({
    clock,
    patient,
    onBreath: (breath) => breaths.push(breath),
  });
  return {
    clock,
    breaths,
    dispose(): void {
      detector.dispose();
    },
  };
}

const BREATHING = patientWith({
  vitals: { rr: 12, etco2: 40 },
  attachments: { co2Line: true },
});

describe("L15-CO2-002 breath detection", () => {
  it("L15-CO2-002 finds the breaths of the capnogram at about the respiratory rate", () => {
    const { clock, breaths } = rig(() => BREATHING);
    clock.advanceBy(60_000);
    expect(breaths.length).toBeGreaterThanOrEqual(10);
    expect(breaths.length).toBeLessThanOrEqual(13);
  });

  it("L15-CO2-002 reports the peak of each breath near the EtCO2 of the patient", () => {
    const { clock, breaths } = rig(() => BREATHING);
    clock.advanceBy(30_000);
    for (const breath of breaths) {
      expect(breath.peakMmHg).toBeGreaterThan(34);
      expect(breath.peakMmHg).toBeLessThan(46);
    }
  });

  it("L15-CO2-002 reports the start of each breath in order, on average 5 s apart at 12 per minute", () => {
    const { clock, breaths } = rig(() => BREATHING);
    clock.advanceBy(60_000);
    const starts = breaths.map((breath) => breath.startedAtMs);
    expect([...starts].sort((left, right) => left - right)).toEqual(starts);
    const gaps = starts.slice(1).map((start, index) => start - (starts.at(index) ?? 0));
    const meanGap = gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length;
    expect(meanGap).toBeGreaterThan(4200);
    expect(meanGap).toBeLessThan(5800);
    expect(Math.min(...gaps)).toBeGreaterThan(2500);
  });

  it("L15-CO2-002 reports no breath without a sampling line", () => {
    const patient = patientWith({
      vitals: { rr: 12, etco2: 40 },
      attachments: { co2Line: false },
    });
    const { clock, breaths } = rig(() => patient);
    clock.advanceBy(30_000);
    expect(breaths).toEqual([]);
  });

  it("L15-CO2-004 OQ-258 reports no breath when the CO2 stays below 8 mmHg", () => {
    const patient = patientWith({
      vitals: { rr: 12, etco2: 5 },
      attachments: { co2Line: true },
    });
    const { clock, breaths } = rig(() => patient);
    clock.advanceBy(60_000);
    expect(breaths).toEqual([]);
  });

  it("L15-CO2-004 reports no breath when the patient does not breathe", () => {
    const patient = patientWith({
      vitals: { rr: 0, etco2: null },
      attachments: { co2Line: true },
    });
    const { clock, breaths } = rig(() => patient);
    clock.advanceBy(60_000);
    expect(breaths).toEqual([]);
  });

  it("L15-CO2-002 stops when the detector is disposed", () => {
    const { clock, breaths, dispose } = rig(() => BREATHING);
    clock.advanceBy(20_000);
    const seen = breaths.length;
    dispose();
    clock.advanceBy(60_000);
    expect(breaths.length).toBe(seen);
  });
});
