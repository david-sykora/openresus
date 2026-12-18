import { describe, expect, it } from "vitest";

import { addBreath, endTidal, respiratoryRate } from "./co2-measures.js";

import type { Breath } from "./co2-measures.js";

function breath(startedAtMs: number, peakMmHg: number): Breath {
  return { startedAtMs, peakMmHg, detectedAtMs: startedAtMs + 1500 };
}

function breaths(count: number, periodMs: number, peak: number): readonly Breath[] {
  return Array.from({ length: count }, (_value, index) => breath(index * periodMs, peak));
}

describe("L15-CO2-002 EtCO2", () => {
  it("L15-CO2-002 is the maximum peak of the last 20 s", () => {
    const list = [breath(0, 50), breath(4000, 38), breath(8000, 41)];
    expect(endTidal(list, 10_000)).toBe(50);
    expect(endTidal(list, 21_600)).toBe(41);
    expect(endTidal(list, 40_000)).toBeUndefined();
  });

  it("L15-CO2-002 has no value before a breath", () => {
    expect(endTidal([], 5000)).toBeUndefined();
  });

  it("L15-CO2-002 keeps the last 8 breaths and the breaths of the last 20 s", () => {
    let list: readonly Breath[] = [];
    for (const entry of breaths(30, 4000, 40)) {
      list = addBreath(list, entry);
    }
    expect(list.length).toBe(8);
    list = [];
    for (const entry of breaths(30, 500, 40)) {
      list = addBreath(list, entry);
    }
    expect(list.length).toBeGreaterThan(8);
    expect(list.length).toBeLessThanOrEqual(41);
  });
});

describe("L15-CO2-002 RR", () => {
  it("L15-CO2-002 is empty before the first breath and 0 until two breaths define a rate", () => {
    expect(respiratoryRate([], 0)).toBeUndefined();
    expect(respiratoryRate([breath(0, 40)], 2000)).toBe(0);
  });

  it("L15-CO2-002 is the rate of the average interval of the last 8 breaths", () => {
    expect(respiratoryRate(breaths(2, 5000, 40), 7000)).toBeCloseTo(12, 6);
    const slowThenFast = [
      ...breaths(3, 6000, 40),
      ...breaths(8, 3000, 40).map((entry) => breath(entry.startedAtMs + 100_000, 40)),
    ];
    expect(respiratoryRate(slowThenFast, 123_000)).toBeCloseTo(20, 6);
  });

  it("L15-CO2-002 OQ-391 reads 0 once no breath was detected for 20 s, as the EtCO2 goes", () => {
    const list = breaths(8, 4000, 40);
    const lastDetected = 7 * 4000 + 1500;
    expect(respiratoryRate(list, lastDetected + 19_999)).toBeCloseTo(15, 6);
    expect(respiratoryRate(list, lastDetected + 20_000)).toBe(0);
    expect(endTidal(list, lastDetected + 20_000)).toBeUndefined();
  });

  it("L15-CO2-002 OQ-391 a pause of 20 s or more is no interval: the rate comes back from the new breaths only", () => {
    const before = breaths(8, 4000, 40);
    const after = [breath(90_000, 40), breath(93_000, 40)];
    expect(respiratoryRate([...before, breath(90_000, 40)], 91_500)).toBe(0);
    expect(respiratoryRate([...before, ...after], 94_500)).toBeCloseTo(20, 6);
  });
});
