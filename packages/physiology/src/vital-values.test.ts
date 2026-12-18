import { describe, expect, it } from "vitest";

import { NUMERIC_VITAL_SHAPE } from "@openresus/protocol";

import { steadyTarget } from "./vital-target.js";
import {
  NUMERIC_VITAL_KEYS,
  completeVitals,
  deriveMean,
  evaluateVitalTargets,
  mapVitals,
  roundVital,
  roundVitals,
  withoutHeartRate,
  zipVitals,
} from "./vital-values.js";

import type { VitalRecord, VitalTargets, VitalValues } from "./vital-values.js";

const VALUES: VitalValues = {
  hr: 80,
  spo2: 98,
  systolic: 120,
  diastolic: 80,
  mean: 93,
  etco2: 38,
  rr: 16,
  temperatureC: 36.8,
  perfusionIndex: 4,
  cohb: 1,
  methb: 1,
};

describe("numeric vitals", () => {
  it("are exactly the numeric vitals of the protocol", () => {
    expect([...NUMERIC_VITAL_KEYS].sort()).toEqual(Object.keys(NUMERIC_VITAL_SHAPE).sort());
  });

  it("are mapped entry by entry with the name of each vital", () => {
    const names = mapVitals(VALUES, (_value, key) => key);

    for (const key of NUMERIC_VITAL_KEYS) {
      expect(Object.entries(names).find(([name]) => name === key)?.[1]).toBe(key);
    }
    expect(Object.keys(names)).toHaveLength(NUMERIC_VITAL_KEYS.length);
  });

  it("are zipped entry by entry", () => {
    const doubled = zipVitals(VALUES, VALUES, (first, second) => first + second);

    expect(doubled.hr).toBe(160);
    expect(doubled.temperatureC).toBeCloseTo(73.6);
    expect(doubled.methb).toBe(2);
  });

  it("are completed from a partial set with undefined for the missing ones", () => {
    const complete: VitalRecord<number | undefined> = completeVitals({ hr: 50, spo2: 0 });

    expect(complete.hr).toBe(50);
    expect(complete.spo2).toBe(0);
    expect(complete.systolic).toBeUndefined();
    expect(Object.keys(complete)).toHaveLength(NUMERIC_VITAL_KEYS.length);
  });
});

describe("deriveMean", () => {
  it("derives round((systolic + 2 * diastolic) / 3) when no mean is given", () => {
    expect(deriveMean({ systolic: 120, diastolic: 80 }).mean).toBe(93);
    expect(deriveMean({ systolic: 90, diastolic: 60 }).mean).toBe(70);
    expect(deriveMean({ systolic: 100, diastolic: 50 }).mean).toBe(67);
    expect(deriveMean({ systolic: 101, diastolic: 50 }).mean).toBe(67);
    expect(deriveMean({ systolic: 102, diastolic: 50 }).mean).toBe(67);
    expect(deriveMean({ systolic: 103, diastolic: 50 }).mean).toBe(68);
  });

  it("derives 0 and the largest values", () => {
    expect(deriveMean({ systolic: 0, diastolic: 0 }).mean).toBe(0);
    expect(deriveMean({ systolic: 250, diastolic: 150 }).mean).toBe(183);
  });

  it("lets an explicit mean win, also 0", () => {
    expect(deriveMean({ systolic: 120, diastolic: 80, mean: 100 }).mean).toBe(100);
    expect(deriveMean({ systolic: 120, diastolic: 80, mean: 0 }).mean).toBe(0);
  });

  it("derives nothing when only one of systolic and diastolic is given", () => {
    expect(deriveMean({ systolic: 120 })).toEqual({ systolic: 120 });
    expect(deriveMean({ diastolic: 80 })).toEqual({ diastolic: 80 });
    expect(deriveMean({ hr: 60 })).toEqual({ hr: 60 });
    expect(deriveMean({})).toEqual({});
  });

  it("keeps the other vitals and does not change its input", () => {
    const input = Object.freeze({ systolic: 120, diastolic: 80, hr: 60 });

    expect(deriveMean(input)).toEqual({ systolic: 120, diastolic: 80, hr: 60, mean: 93 });
    expect(input).toEqual({ systolic: 120, diastolic: 80, hr: 60 });
  });
});

describe("withoutHeartRate", () => {
  it("US-01 drops hr and keeps the other vitals", () => {
    const vitals = { hr: 100, spo2: 92, systolic: 90 };

    expect(withoutHeartRate(vitals)).toEqual({ spo2: 92, systolic: 90 });
    expect(vitals.hr).toBe(100);
  });

  it("US-01 leaves vitals without hr as they are", () => {
    expect(withoutHeartRate({ rr: 20 })).toEqual({ rr: 20 });
    expect(withoutHeartRate({})).toEqual({});
  });
});

describe("evaluateVitalTargets", () => {
  it("evaluates every target at the session time", () => {
    const targets: VitalTargets = mapVitals(VALUES, (value) => steadyTarget(value, 0));

    expect(evaluateVitalTargets(targets, 1_000)).toEqual(VALUES);
  });
});

describe("roundVital", () => {
  it("rounds temperature to 0.1 degrees", () => {
    expect(roundVital("temperatureC", 36.84)).toBe(36.8);
    expect(roundVital("temperatureC", 36.85)).toBe(36.9);
    expect(roundVital("temperatureC", 20)).toBe(20);
    expect(roundVital("temperatureC", 45)).toBe(45);
  });

  it("rounds every other vital to an integer, halves up", () => {
    expect(roundVital("hr", 79.49)).toBe(79);
    expect(roundVital("hr", 79.5)).toBe(80);
    expect(roundVital("spo2", 97.6)).toBe(98);
    expect(roundVital("etco2", 0.4)).toBe(0);
    expect(roundVital("cohb", 1.4)).toBe(1);
  });

  it("rounds perfusion index to two decimals", () => {
    expect(roundVital("perfusionIndex", 4.5)).toBe(4.5);
    expect(roundVital("perfusionIndex", 4.234)).toBe(4.23);
    expect(roundVital("perfusionIndex", 4.236)).toBe(4.24);
    expect(roundVital("perfusionIndex", 0)).toBe(0);
    expect(roundVital("perfusionIndex", 20)).toBe(20);
    expect(roundVital("perfusionIndex", 0.004)).toBe(0);
    expect(roundVital("perfusionIndex", 0.005)).toBe(0.01);
  });

  it("rounds MetHb to one decimal", () => {
    expect(roundVital("methb", 0.5)).toBe(0.5);
    expect(roundVital("methb", 0.44)).toBe(0.4);
    expect(roundVital("methb", 0.46)).toBe(0.5);
    expect(roundVital("methb", 0)).toBe(0);
    expect(roundVital("methb", 100)).toBe(100);
  });

  it("rounds a whole set of vitals", () => {
    const rounded = roundVitals({ ...VALUES, hr: 80.4, temperatureC: 36.84 });

    expect(rounded.hr).toBe(80);
    expect(rounded.temperatureC).toBe(36.8);
    expect(rounded.spo2).toBe(98);
  });
});
