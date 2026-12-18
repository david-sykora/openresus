import { describe, expect, it } from "vitest";

import { factoryProfile } from "./setup-factory.js";
import {
  acceptsPatched,
  choice,
  expectSetting,
  factoryOf,
  range,
  toggle,
  valueAt,
  withValue,
} from "./setup-profile.test-support.js";

import type { Patch } from "./setup-profile.test-support.js";

/** The range rules of the limits of one patient category, as the chapter states them. */
interface Rules {
  readonly lowMin: number;
  readonly highMax: number;
  readonly gap: number;
}

/** What one limit row accepts. */
interface LimitRowCase {
  readonly path: string;
  readonly adu: Rules;
  readonly ped: Rules;
  /** The levels of the row, in the order of the table. */
  readonly levels: readonly string[];
  /** Changes of the factory profile that stop another rule from deciding the test. */
  readonly base?: readonly Patch[];
}

const CATEGORIES = ["adu", "ped"] as const;

/** Every level word any row or any other field offers; a row refuses the ones it does not list. */
const ALL_LEVEL_WORDS = ["high", "medium", "low", "med"] as const;

/** Rules of the heart rate and pulse rate rows. */
const RATE: Rules = { lowMin: 15, highMax: 300, gap: 2 };

/** The NIBP rows share the distance of 5 mmHg. */
const NIBP_GAP = 5;

/** The SpO2 desaturation limit at its lowest, so that the lowest SpO2 limit is valid. */
const DESAT_LOW: Patch = { path: "alarms.spo2Desat", value: { adu: 50, ped: 50 } };

/** Whether the profile with the row replaced is accepted. */
function acceptsRow(testCase: LimitRowCase, row: unknown): boolean {
  return acceptsPatched(...(testCase.base ?? []), { path: testCase.path, value: row });
}

/** The factory row with the limits of one category replaced. */
function withLimits(path: string, category: string, limits: unknown): unknown {
  return withValue(factoryOf(path), category, limits);
}

/** The accepted and the refused limits of one category of a row, with the reason of each. */
function expectCategory(testCase: LimitRowCase, category: (typeof CATEGORIES)[number]): void {
  const { path } = testCase;
  const { lowMin, highMax, gap } = category === "adu" ? testCase.adu : testCase.ped;
  const mid = lowMin + 10;
  const ok = (limits: unknown): boolean => acceptsRow(testCase, withLimits(path, category, limits));
  const where = `${path}.${category}`;
  expect(ok({ high: lowMin + gap, low: lowMin }), `${where} lowest pair`).toBe(true);
  expect(ok({ high: highMax, low: highMax - gap }), `${where} highest pair`).toBe(true);
  expect(ok({ high: mid + gap, low: mid }), `${where} the smallest distance`).toBe(true);
  expect(ok({ high: highMax, low: lowMin }), `${where} widest pair`).toBe(true);
  expect(ok({ high: mid + gap - 1, low: mid }), `${where} distance below the smallest`).toBe(false);
  expect(ok({ high: mid, low: mid + gap }), `${where} low above high`).toBe(false);
  expect(ok({ high: highMax, low: lowMin - 1 }), `${where} low below its range`).toBe(false);
  expect(ok({ high: highMax + 1, low: lowMin }), `${where} high above its range`).toBe(false);
  expect(ok({ high: highMax, low: highMax - gap + 1 }), `${where} low above its range`).toBe(false);
  expect(ok({ high: lowMin + gap - 1, low: lowMin }), `${where} high below its range`).toBe(false);
  expect(ok({ high: highMax - 0.5, low: lowMin }), `${where} fractional high`).toBe(false);
  expect(ok({ high: highMax, low: "off" }), `${where} low off`).toBe(false);
  expect(ok({ high: highMax }), `${where} missing low`).toBe(false);
  expect(ok({ high: highMax, low: lowMin, extra: 1 }), `${where} unknown field`).toBe(false);
}

/** A limit row with two limits per category: factory, ranges, distance, level, enabled and strictness. */
function expectLimitRow(testCase: LimitRowCase): void {
  const { path, levels } = testCase;
  expect(valueAt(factoryProfile, path)).toEqual(factoryOf(path));
  for (const category of CATEGORIES) {
    expectCategory(testCase, category);
  }
  for (const enabled of [true, false]) {
    expect(
      acceptsRow(testCase, withValue(factoryOf(path), "enabled", enabled)),
      `enabled ${String(enabled)}`,
    ).toBe(true);
  }
  for (const enabled of ["on", 1, null, undefined]) {
    expect(acceptsRow(testCase, withValue(factoryOf(path), "enabled", enabled))).toBe(false);
  }
  for (const level of ALL_LEVEL_WORDS) {
    expect(acceptsRow(testCase, withValue(factoryOf(path), "level", level)), `level ${level}`).toBe(
      levels.includes(level),
    );
  }
  expect(acceptsRow(testCase, withValue(factoryOf(path), "extra", 1))).toBe(false);
  expect(acceptsRow(testCase, withValue(factoryOf(path), "adu", undefined))).toBe(false);
  expect(acceptsRow(testCase, withValue(factoryOf(path), "ped", undefined))).toBe(false);
  expect(acceptsRow(testCase, null)).toBe(false);
}

describe("D3-SET-200 to D3-SET-209 alarm limit rows", () => {
  it("D3-SET-200 alarms.hr is on with level high or medium and 15 to 300 with a distance of 2, factory on, medium, 120/50 and 160/75", () => {
    expectLimitRow({
      path: "alarms.hr",
      adu: RATE,
      ped: RATE,
      levels: ["high", "medium"],
    });
  });

  it("D3-SET-201 alarms.pr is off with level high, medium or low and the ranges of the HR row, factory off, medium, 120/50 and 160/75", () => {
    expectLimitRow({
      path: "alarms.pr",
      adu: RATE,
      ped: RATE,
      levels: ["high", "medium", "low"],
      base: [{ path: "alarms.hr", value: withValue(factoryOf("alarms.hr"), "enabled", false) }],
    });
  });

  it("D3-SET-200 D3-SET-201 D3-ALM-030 the HR row and the PR row are never both on", () => {
    const hr = (enabled: boolean): Patch => ({
      path: "alarms.hr",
      value: withValue(factoryOf("alarms.hr"), "enabled", enabled),
    });
    const pr = (enabled: boolean): Patch => ({
      path: "alarms.pr",
      value: withValue(factoryOf("alarms.pr"), "enabled", enabled),
    });
    expect(acceptsPatched(hr(true), pr(false))).toBe(true);
    expect(acceptsPatched(hr(false), pr(true))).toBe(true);
    expect(acceptsPatched(hr(false), pr(false))).toBe(true);
    expect(acceptsPatched(hr(true), pr(true))).toBe(false);
  });

  it("D3-SET-200 OQ-2400 the level of a limit row is high or medium, and low only in the PR row", () => {
    const rows = [
      "alarms.hr",
      "alarms.spo2",
      "alarms.nibpSys",
      "alarms.nibpMean",
      "alarms.nibpDia",
      "alarms.etco2",
      "alarms.fico2",
      "alarms.awrr",
    ];
    for (const path of rows) {
      const level = (value: string): boolean =>
        acceptsPatched({ path, value: withValue(factoryOf(path), "level", value) });
      expect([path, level("high"), level("medium"), level("low")]).toEqual([
        path,
        true,
        true,
        false,
      ]);
    }
    const pr = (value: string): boolean =>
      acceptsPatched(
        { path: "alarms.hr", value: withValue(factoryOf("alarms.hr"), "enabled", false) },
        { path: "alarms.pr", value: withValue(factoryOf("alarms.pr"), "level", value) },
      );
    expect([pr("high"), pr("medium"), pr("low")]).toEqual([true, true, true]);
  });

  it("D3-SET-202 alarms.spo2 is on with level high or medium and 50 to 100 with a distance of 1, factory on, medium, 100/90", () => {
    const rules: Rules = { lowMin: 50, highMax: 100, gap: 1 };
    expectLimitRow({
      path: "alarms.spo2",
      adu: rules,
      ped: rules,
      levels: ["high", "medium"],
      base: [DESAT_LOW],
    });
  });

  it("D3-SET-203 alarms.spo2Desat is 50 to 99 per category, factory 80 and 80", () => {
    expect(valueAt(factoryProfile, "alarms.spo2Desat")).toEqual({ adu: 80, ped: 80 });
    expect(factoryOf("alarms.spo2Desat")).toEqual({ adu: 80, ped: 80 });
    for (const category of CATEGORIES) {
      const desat = (value: unknown): boolean =>
        acceptsPatched({
          path: "alarms.spo2Desat",
          value: withValue(factoryOf("alarms.spo2Desat"), category, value),
        });
      expect(desat(50), `${category} 50`).toBe(true);
      expect(desat(90), `${category} 90 equals the low limit`).toBe(true);
      expect(desat(49), `${category} 49`).toBe(false);
      expect(desat(91), `${category} 91 is above the low limit`).toBe(false);
      expect(desat(100), `${category} 100`).toBe(false);
      expect(desat(80.5), `${category} 80.5`).toBe(false);
      expect(desat("80"), `${category} text`).toBe(false);
    }
    expect(acceptsPatched({ path: "alarms.spo2Desat", value: { adu: 80 } })).toBe(false);
    expect(
      acceptsPatched({ path: "alarms.spo2Desat", value: { adu: 80, ped: 80, extra: 1 } }),
    ).toBe(false);
  });

  it("D3-SET-202 D3-SET-203 the SpO2 low limit of each category stays at or above its desaturation limit and below its high limit", () => {
    const spo2 = (category: string, limits: unknown): Patch => ({
      path: "alarms.spo2",
      value: withValue(factoryOf("alarms.spo2"), category, limits),
    });
    const desat = (category: string, value: number): Patch => ({
      path: "alarms.spo2Desat",
      value: withValue(factoryOf("alarms.spo2Desat"), category, value),
    });
    for (const category of CATEGORIES) {
      expect(acceptsPatched(desat(category, 99), spo2(category, { high: 100, low: 99 }))).toBe(
        true,
      );
      expect(acceptsPatched(desat(category, 99), spo2(category, { high: 100, low: 98 }))).toBe(
        false,
      );
      expect(acceptsPatched(desat(category, 70), spo2(category, { high: 100, low: 70 }))).toBe(
        true,
      );
      expect(acceptsPatched(desat(category, 71), spo2(category, { high: 100, low: 70 }))).toBe(
        false,
      );
    }
    // The desaturation limit of the adult category does not constrain the paediatric limits.
    expect(acceptsPatched(desat("adu", 99), spo2("adu", { high: 100, low: 99 }))).toBe(true);
  });

  it("D3-SET-204 alarms.nibpSys is on with level high or medium, low 25 and high up to 290 adult or 240 paediatric with a distance of 5, factory 160/90 and 120/70", () => {
    expectLimitRow({
      path: "alarms.nibpSys",
      adu: { lowMin: 25, highMax: 290, gap: NIBP_GAP },
      ped: { lowMin: 25, highMax: 240, gap: NIBP_GAP },
      levels: ["high", "medium"],
    });
  });

  it("D3-SET-205 alarms.nibpMean is as the systolic row with low from 15 and high up to 260 adult or 215 paediatric, factory 110/60 and 90/50", () => {
    expectLimitRow({
      path: "alarms.nibpMean",
      adu: { lowMin: 15, highMax: 260, gap: NIBP_GAP },
      ped: { lowMin: 15, highMax: 215, gap: NIBP_GAP },
      levels: ["high", "medium"],
    });
  });

  it("D3-SET-206 alarms.nibpDia is as the systolic row with low from 10 and high up to 250 adult or 200 paediatric, factory 90/50 and 70/40", () => {
    expectLimitRow({
      path: "alarms.nibpDia",
      adu: { lowMin: 10, highMax: 250, gap: NIBP_GAP },
      ped: { lowMin: 10, highMax: 200, gap: NIBP_GAP },
      levels: ["high", "medium"],
    });
  });

  it("D3-SET-207 alarms.etco2 is on with level high or medium and 1 to 99 with a distance of 2, factory 50/25 for both categories", () => {
    const rules: Rules = { lowMin: 1, highMax: 99, gap: 2 };
    expectLimitRow({ path: "alarms.etco2", adu: rules, ped: rules, levels: ["high", "medium"] });
  });

  it("D3-SET-208 alarms.fico2 is on with level high or medium and a high limit of 1 to 99 per category, factory 4", () => {
    const path = "alarms.fico2";
    expect(valueAt(factoryProfile, path)).toEqual(factoryOf(path));
    for (const category of CATEGORIES) {
      const ok = (limits: unknown): boolean =>
        acceptsPatched({ path, value: withValue(factoryOf(path), category, limits) });
      expect(ok({ high: 1 }), `${category} 1`).toBe(true);
      expect(ok({ high: 99 }), `${category} 99`).toBe(true);
      expect(ok({ high: 0 }), `${category} 0`).toBe(false);
      expect(ok({ high: 100 }), `${category} 100`).toBe(false);
      expect(ok({ high: 4.5 }), `${category} fraction`).toBe(false);
      expect(ok({ high: 4, low: 1 }), `${category} has no low limit`).toBe(false);
      expect(ok({}), `${category} missing high`).toBe(false);
    }
    for (const level of ALL_LEVEL_WORDS) {
      expect(acceptsPatched({ path, value: withValue(factoryOf(path), "level", level) })).toBe(
        level === "high" || level === "medium",
      );
    }
    expect(acceptsPatched({ path, value: withValue(factoryOf(path), "enabled", "on") })).toBe(
      false,
    );
  });

  it("D3-SET-209 alarms.awrr is on with level high or medium and 6 to 100 with a distance of 2, factory 30/8 for both categories", () => {
    const rules: Rules = { lowMin: 6, highMax: 100, gap: 2 };
    expectLimitRow({ path: "alarms.awrr", adu: rules, ped: rules, levels: ["high", "medium"] });
  });
});

describe("D3-SET-035 and D3-SET-211 to D3-SET-222 alarm settings", () => {
  it("D3-SET-035 alarms.noBatteryStatusIndicator is a boolean, factory on", () => {
    toggle("alarms.noBatteryStatusIndicator");
  });

  it("D3-SET-211 alarms.pauseTime is 1, 2, 3, 5, 10 or 15 minutes or permanent, factory 2", () => {
    expectSetting(
      "alarms.pauseTime",
      [1, 3, 5, 10, 15, "permanent"],
      [0, 4, 6, 20, "forever", "Permanent", "2", null, undefined],
    );
  });

  it("D3-SET-212 alarms.audioOff is enabled or disabled, factory disabled", () => {
    choice("alarms.audioOff", ["enabled", "disabled"]);
    expect(acceptsPatched({ path: "alarms.audioOff", value: true })).toBe(false);
  });

  it("D3-SET-213 alarms.volume is 1 to 10, factory 2, and cannot be silent (OQ-2226)", () => {
    range("alarms.volume", 1, 10);
  });

  it("D3-SET-214 alarms.reminderTone is a boolean, factory off", () => {
    toggle("alarms.reminderTone");
  });

  it("D3-SET-215 alarms.reminderVolume is high, medium or low, factory medium", () => {
    choice("alarms.reminderVolume", ["high", "medium", "low"]);
    expect(acceptsPatched({ path: "alarms.reminderVolume", value: "med" })).toBe(false);
  });

  it("D3-SET-216 alarms.latching is a boolean, factory off", () => {
    toggle("alarms.latching");
  });

  it("D3-SET-217 alarms.showLimits is a boolean, factory on", () => {
    toggle("alarms.showLimits");
  });

  it("D3-SET-218 alarms.ecgLeadOffLevel is high, medium or low, factory low", () => {
    choice("alarms.ecgLeadOffLevel", ["high", "medium", "low"]);
  });

  it("D3-SET-219 alarms.spo2SensorOffLevel is high, medium or low, factory low", () => {
    choice("alarms.spo2SensorOffLevel", ["high", "medium", "low"]);
  });

  it("D3-SET-220 alarms.toneIntervalHighS is 3 to 15 seconds, factory 10", () => {
    range("alarms.toneIntervalHighS", 3, 15);
  });

  it("D3-SET-221 alarms.toneIntervalMediumS is 3 to 30 seconds, factory 20", () => {
    range("alarms.toneIntervalMediumS", 3, 30);
  });

  it("D3-SET-222 alarms.toneIntervalLowS is 16 to 30 seconds, factory 20", () => {
    range("alarms.toneIntervalLowS", 16, 30);
  });
});
