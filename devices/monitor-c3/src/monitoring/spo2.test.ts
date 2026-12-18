import { describe, expect, it } from "vitest";

import { patientWith } from "./fixtures.test-support.js";
import {
  LOW_PERFUSION_PERCENT,
  PLETH_PEAK_SHARE,
  PR_RANGE_PER_MIN,
  SPO2_RANGE_PERCENT,
  SPO2_READY_MS,
  SPO2_SECOND_MS,
  averagedValues,
  averagingSecondsOf,
  isLowPerfusion,
  pulseBarShare,
  sampleOf,
  withSample,
} from "./spo2.js";

import type { OximeterSample } from "./spo2.js";

const PULSE = (spo2: number, pr: number): OximeterSample => ({ spo2, pr });
const NO_PULSE: OximeterSample = { spo2: undefined, pr: undefined };

describe("the oximeter values", () => {
  it("C3-SPO-006 averages over 3 s for 2-4 s, 5 s for 4-6 s and 8 to 16 s as written", () => {
    expect(
      (["2-4s", "4-6s", "8s", "10s", "12s", "14s", "16s"] as const).map(averagingSecondsOf),
    ).toEqual([3, 5, 8, 10, 12, 14, 16]);
  });

  it("C3-SPO-006 takes the mean of the server values of the last seconds, one sample per second", () => {
    const window = [90, 92, 94, 96].reduce<readonly OximeterSample[]>(
      (list, spo2) => withSample(list, PULSE(spo2, 60 + spo2 - 90), 3),
      [],
    );
    expect(window.map((sample) => sample.spo2)).toEqual([92, 94, 96]);
    expect(averagedValues(window)).toEqual({ spo2: 94, pr: 64 });
    expect(SPO2_SECOND_MS).toBe(1000);
  });

  it("C3-SPO-003 shows SpO2 as an integer from 1 to 100 without a less-than rule", () => {
    expect(SPO2_RANGE_PERCENT).toEqual({ min: 1, max: 100 });
    expect(averagedValues([PULSE(49.6, 60)]).spo2).toBe(50);
    expect(averagedValues([PULSE(100, 60)]).spo2).toBe(100);
    expect(averagedValues([PULSE(1, 60)]).spo2).toBe(1);
    expect(averagedValues([PULSE(0, 60)]).spo2).toBeUndefined();
  });

  it("C3-SPO-002 shows PR from 25 to 240 per minute and the bars outside", () => {
    expect(PR_RANGE_PER_MIN).toEqual({ min: 25, max: 240 });
    expect(averagedValues([PULSE(97, 25)]).pr).toBe(25);
    expect(averagedValues([PULSE(97, 240)]).pr).toBe(240);
    expect(averagedValues([PULSE(97, 24)]).pr).toBeUndefined();
    expect(averagedValues([PULSE(97, 241)]).pr).toBeUndefined();
  });

  it("C3-SPO-009 keeps the mean of the seconds that had a pulse until the whole window is without one", () => {
    const window = [PULSE(96, 80), NO_PULSE, NO_PULSE];
    expect(averagedValues(window)).toEqual({ spo2: 96, pr: 80 });
    expect(averagedValues([NO_PULSE, NO_PULSE])).toEqual({ spo2: undefined, pr: undefined });
    expect(averagedValues([])).toEqual({ spo2: undefined, pr: undefined });
  });

  it("C3-SPO-014 reads SpO2 and the server hr as PR while the patient has a pulse and nothing without one", () => {
    const patient = patientWith({ vitals: { spo2: 91, hr: 77 } });
    expect(sampleOf(patient)).toEqual({ spo2: 91, pr: 77 });
    const pulseless = patientWith({ flags: { pulsePresent: false } });
    expect(sampleOf(pulseless)).toEqual(NO_PULSE);
    expect(sampleOf(patientWith({ vitals: { spo2: null, hr: null } }))).toEqual(NO_PULSE);
  });

  it("C3-SPO-001 OQ-603 fills the pulse-signal bar with the perfusion index divided by 10 %, full at 10 % and above", () => {
    expect(pulseBarShare(0)).toBe(0);
    expect(pulseBarShare(2.5)).toBe(0.25);
    expect(pulseBarShare(10)).toBe(1);
    expect(pulseBarShare(18)).toBe(1);
    expect(pulseBarShare(null)).toBe(0);
  });

  it("C3-SPO-009 OQ-603 calls a perfusion index below 0.3 % low perfusion", () => {
    expect(LOW_PERFUSION_PERCENT).toBe(0.3);
    expect(isLowPerfusion(patientWith({ vitals: { perfusionIndex: 0.29 } }))).toBe(true);
    expect(isLowPerfusion(patientWith({ vitals: { perfusionIndex: 0.3 } }))).toBe(false);
  });

  it("C3-SPO-009 OQ-754 treats a perfusion index that the server does not give as 0, which is low perfusion", () => {
    expect(isLowPerfusion(patientWith({ vitals: { perfusionIndex: null } }))).toBe(true);
    expect(pulseBarShare(null)).toBe(0);
  });

  it("C3-SPO-005 OQ-603 fills 70 % of the curve field with the peaks of the pleth and 30 % with low perfusion", () => {
    expect(PLETH_PEAK_SHARE).toEqual({ normal: 0.7, low: 0.3 });
  });

  it("C3-SPO-004 OQ-601 shows the first values 10 s after the sensor was put on", () => {
    expect(SPO2_READY_MS).toBe(10_000);
  });
});
