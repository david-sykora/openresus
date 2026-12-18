import { describe, expect, it } from "vitest";

import { MonitorB8SetupProfileSchema, monitorB8FactoryProfile } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { withLimitSetting } from "./alarm-settings.js";
import {
  LIMIT_FIELDS,
  LIMIT_RANGES,
  limitAtIndex,
  limitText,
  neighbourValue,
  rangeOf,
  roundToRange,
  spinnerIndexOf,
  valueCountOf,
  valuesOfRange,
} from "./limit-ranges.js";

/** The factory profile with both critical alarms wide open, so that a basic alarm can be tried alone. */
function alone(): MonitorB8SetupProfile {
  const open = { enabled: true, high: "off", low: "off" } as const;
  return withLimitSetting(
    withLimitSetting(monitorB8FactoryProfile, "hrCritical", open),
    "spo2Critical",
    open,
  );
}

function accepts(profile: MonitorB8SetupProfile): boolean {
  return MonitorB8SetupProfileSchema.safeParse(profile).success;
}

describe("MonitorB8 limit ranges: one table, checked against the setup profile schema", () => {
  it("B8-ALM-186 B8-SET-200 to B8-SET-210 OQ-1228 every row of the table is the range of its field in the schema: the ends are accepted, a step beyond either end and a value between two steps are rejected", () => {
    for (const field of LIMIT_FIELDS) {
      const range = rangeOf(field);
      const base = alone();
      const set = (high: number | "off", low: number | "off"): MonitorB8SetupProfile =>
        withLimitSetting(base, field, { enabled: true, high, low });
      expect(accepts(set(range.max, range.min)), `${field} ends`).toBe(true);
      expect(accepts(set(range.max + range.step, range.min)), `${field} above`).toBe(false);
      expect(accepts(set(range.max, range.min - range.step)), `${field} below`).toBe(false);
      expect(accepts(set(range.max, range.min + range.step / 2)), `${field} between`).toBe(false);
      expect(accepts(set("off", "off")), `${field} off`).toBe(true);
    }
  });

  it("B8-ALM-186 OQ-1228 the ranges and steps are those of the specification: HR, critical HR and PR 30-240 step 5, SpO2 30-100 step 1, NIBP 10-250 step 5, EtCO2 1-99, RR 1-60, T1 25.0-45.0 step 0.1", () => {
    expect(LIMIT_RANGES.hr).toEqual({ min: 30, max: 240, step: 5, decimals: 0 });
    expect(LIMIT_RANGES.hrCritical).toEqual(LIMIT_RANGES.hr);
    expect(LIMIT_RANGES.prSpo2).toEqual(LIMIT_RANGES.hr);
    expect(LIMIT_RANGES.spo2).toEqual({ min: 30, max: 100, step: 1, decimals: 0 });
    expect(LIMIT_RANGES.spo2Critical).toEqual(LIMIT_RANGES.spo2);
    expect(LIMIT_RANGES.nibpSys).toEqual({ min: 10, max: 250, step: 5, decimals: 0 });
    expect(LIMIT_RANGES.nibpMean).toEqual(LIMIT_RANGES.nibpSys);
    expect(LIMIT_RANGES.nibpDia).toEqual(LIMIT_RANGES.nibpSys);
    expect(LIMIT_RANGES.etco2).toEqual({ min: 1, max: 99, step: 1, decimals: 0 });
    expect(LIMIT_RANGES.rrCo2).toEqual({ min: 1, max: 60, step: 1, decimals: 0 });
    expect(LIMIT_RANGES.t1).toEqual({ min: 25, max: 45, step: 0.1, decimals: 1 });
  });

  it("B8-ALM-162 OQ-1247 the fields are listed in the order of the bars and each has a range", () => {
    expect(LIMIT_FIELDS).toEqual([
      "hr",
      "hrCritical",
      "spo2",
      "spo2Critical",
      "prSpo2",
      "nibpSys",
      "nibpMean",
      "nibpDia",
      "etco2",
      "rrCo2",
      "t1",
    ]);
    expect(Object.keys(LIMIT_RANGES).toSorted()).toEqual([...LIMIT_FIELDS].toSorted());
  });
});

describe("MonitorB8 limit ranges: values, steps and the lists of the spinners", () => {
  it("B8-ALM-186 the values of a range are every step from the lowest to the highest, with no drift of the decimal step of T1", () => {
    expect(valuesOfRange(rangeOf("hr")).slice(0, 3)).toEqual([30, 35, 40]);
    expect(valueCountOf(rangeOf("hr"))).toBe(43);
    const t1 = valuesOfRange(rangeOf("t1"));
    expect(t1).toHaveLength(201);
    expect(t1.slice(0, 3)).toEqual([25, 25.1, 25.2]);
    expect(t1.at(-1)).toBe(45);
    expect(t1.includes(36.8)).toBe(true);
  });

  it("B8-ALM-186 a neighbour is one step away and none lies beyond either end of the range", () => {
    const range = rangeOf("spo2");
    expect(neighbourValue(range, 97, 1)).toBe(98);
    expect(neighbourValue(range, 97, -1)).toBe(96);
    expect(neighbourValue(range, 100, 1)).toBeUndefined();
    expect(neighbourValue(range, 30, -1)).toBeUndefined();
    expect(neighbourValue(rangeOf("t1"), 36.8, 1)).toBe(36.9);
    expect(neighbourValue(rangeOf("t1"), 36.8, -1)).toBe(36.7);
  });

  it("B8-ALM-186 OQ-1229 a high limit lists its values and OFF last, a low limit OFF first, and the index and the limit of an index agree both ways", () => {
    const range = rangeOf("hr");
    expect(spinnerIndexOf(range, "high", 30)).toBe(0);
    expect(spinnerIndexOf(range, "high", 240)).toBe(42);
    expect(spinnerIndexOf(range, "high", "off")).toBe(43);
    expect(spinnerIndexOf(range, "low", "off")).toBe(0);
    expect(spinnerIndexOf(range, "low", 30)).toBe(1);
    expect(spinnerIndexOf(range, "low", 240)).toBe(43);
    for (const side of ["high", "low"] as const) {
      for (let index = 0; index <= 43; index += 1) {
        const limit = limitAtIndex(range, side, index);
        expect(limit, `${side} ${String(index)}`).not.toBeUndefined();
        expect(spinnerIndexOf(range, side, limit ?? "off")).toBe(index);
      }
      expect(limitAtIndex(range, side, -1)).toBeUndefined();
      expect(limitAtIndex(range, side, 44)).toBeUndefined();
    }
  });

  it("B8-ALM-192 a result is rounded to the nearest step and clamped to the range, at both ends and for the decimal step", () => {
    const hr = rangeOf("hr");
    expect(roundToRange(hr, 126.25)).toBe(125);
    expect(roundToRange(hr, 127.5)).toBe(130);
    expect(roundToRange(hr, 12)).toBe(30);
    expect(roundToRange(hr, 999)).toBe(240);
    expect(roundToRange(rangeOf("nibpMean"), 59.75)).toBe(60);
    expect(roundToRange(rangeOf("t1"), 38.04)).toBe(38);
    expect(roundToRange(rangeOf("t1"), 38.06)).toBe(38.1);
    expect(roundToRange(rangeOf("spo2"), 102)).toBe(100);
  });

  it("B8-ALM-163 B8-ALM-164 the text of a limit has the decimals of its range and OFF for an off limit", () => {
    expect(limitText(rangeOf("t1"), 38, "OFF")).toBe("38.0");
    expect(limitText(rangeOf("hr"), 150, "OFF")).toBe("150");
    expect(limitText(rangeOf("spo2"), "off", "OFF")).toBe("OFF");
    expect(entryOf(LIMIT_RANGES, "t1").decimals).toBe(1);
  });
});
