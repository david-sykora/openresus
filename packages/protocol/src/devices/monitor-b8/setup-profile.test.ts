import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  FACTORY_SETUP_PROFILE_ID,
  builtinSetupProfilesOf,
  findBuiltinSetupProfile,
} from "../../setup-profile-registry.js";
import { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
import {
  alarmTrainingProfile,
  alsTrainingProfile,
  monitorB8SetupProfiles,
} from "./setup-profiles.js";
import {
  B8_ECG_LEADS,
  B8_LANGUAGES,
  B8_NIBP_CYCLE_TIMES_MIN,
  B8_TEMPERATURE_LABELS,
  steppedInt,
  steppedNumber,
} from "./setup-values.js";

const RecordSchema = z.record(z.string(), z.unknown());

/** The value at a dotted path of a plain object, or `undefined`. */
function valueAt(root: unknown, path: string): unknown {
  let current: unknown = root;
  for (const key of path.split(".")) {
    const parsed = RecordSchema.safeParse(current);
    if (!parsed.success) {
      return undefined;
    }
    current = new Map(Object.entries(parsed.data)).get(key);
  }
  return current;
}

/** A copy of `root` with the value at the dotted path replaced; the result is deliberately untyped. */
function withValue(root: unknown, path: string, value: unknown): unknown {
  const [head, ...rest] = path.split(".");
  const parsed = RecordSchema.parse(root);
  const key = head ?? "";
  const next =
    rest.length === 0
      ? value
      : withValue(new Map(Object.entries(parsed)).get(key), rest.join("."), value);
  return { ...parsed, ...Object.fromEntries([[key, next]]) };
}

function accepts(path: string, value: unknown): boolean {
  return SetupProfileSchema.safeParse(withValue(factoryProfile, path, value)).success;
}

interface Setting {
  readonly path: string;
  readonly factory: unknown;
  readonly allowed: readonly unknown[];
  readonly rejected: readonly unknown[];
}

/** One row of a table: the factory default, every allowed value accepted, the rejected values refused. */
function expectSetting(setting: Setting): void {
  const { path } = setting;
  expect(valueAt(factoryProfile, path)).toEqual(setting.factory);
  expect(SetupProfileSchema.safeParse(factoryProfile).success).toBe(true);
  for (const value of [setting.factory, ...setting.allowed]) {
    expect(accepts(path, value), `${path} accepts ${JSON.stringify(value)}`).toBe(true);
  }
  for (const value of setting.rejected) {
    expect(accepts(path, value), `${path} rejects ${JSON.stringify(value)}`).toBe(false);
  }
}

const NOT_A_BOOLEAN: readonly unknown[] = ["on", 1, 0, null, undefined, "true"];
const BOOLEANS: readonly unknown[] = [true, false];

function toggle(path: string, factory: boolean): void {
  expectSetting({ path, factory, allowed: BOOLEANS, rejected: NOT_A_BOOLEAN });
}

/** A choice: its factory value, every value of the list accepted, the others refused. */
function choice(path: string, factory: unknown, list: readonly unknown[]): void {
  expectSetting({
    path,
    factory,
    allowed: list,
    rejected: ["", "other", 99, null, undefined, "ON"],
  });
}

/** A whole-number range: both ends accepted, one step beyond each end refused. */
function range(path: string, factory: number, min: number, max: number): void {
  expectSetting({
    path,
    factory,
    allowed: [min, max],
    rejected: [min - 1, max + 1, (min + max) / 2 + 0.5, "5", null, undefined],
  });
}

interface LimitsSetting {
  readonly path: string;
  /** The partner alarm that is set to off at both ends, so that no cross rule applies to `path`. */
  readonly partner?: string;
  readonly factory: unknown;
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

/** Rounds away floating point noise, so that a limit of a decimal step is exact. */
function clean(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

/** Limits with both ends off: a critical limit and its basic limit cannot conflict. */
const OFF = { enabled: true, low: "off", high: "off" } as const;

/** The limit object of one alarm: factory, both ends, `off`, the order rule and values off the range or the step. */
function expectLimits(setting: LimitsSetting): void {
  const { path, partner, min, max, step } = setting;
  const base = partner === undefined ? factoryProfile : withValue(factoryProfile, partner, OFF);
  const accepts = (target: string, value: unknown): boolean =>
    SetupProfileSchema.safeParse(withValue(base, target, value)).success;
  const wide = { enabled: true, low: min, high: max };
  expect(valueAt(factoryProfile, path)).toEqual(setting.factory);
  expect(accepts(path, wide), "both ends").toBe(true);
  expect(accepts(path, { ...wide, enabled: false }), "alarm off").toBe(true);
  expect(accepts(path, { enabled: true, low: "off", high: "off" }), "both off").toBe(true);
  expect(accepts(path, { enabled: true, low: "off", high: min }), "low off").toBe(true);
  expect(accepts(path, { enabled: true, low: max, high: "off" }), "high off").toBe(true);
  expect(accepts(path, { ...wide, high: clean(min + step) }), "one step apart").toBe(true);
  expect(accepts(path, { ...wide, low: clean(min - step) }), "low below the range").toBe(false);
  expect(accepts(path, { ...wide, high: clean(max + step) }), "high above the range").toBe(false);
  expect(accepts(path, { ...wide, low: clean(min + step / 2) }), "low off the step").toBe(false);
  expect(accepts(path, { ...wide, high: clean(max - step / 2) }), "high off the step").toBe(false);
  expect(accepts(path, { ...wide, low: 100, high: 100 }), "equal limits").toBe(false);
  expect(accepts(path, { ...wide, low: max, high: min }), "low above high").toBe(false);
  expect(accepts(path, { low: min, high: max }), "no enabled").toBe(false);
  expect(accepts(path, { ...wide, enabled: "on" }), "enabled not boolean").toBe(false);
  expect(accepts(path, { ...wide, extra: 1 }), "unknown field").toBe(false);
  expect(accepts(path, { ...wide, low: "0" }), "low as text").toBe(false);
  expect(accepts(path, null), "null").toBe(false);
}

const VOLUMES = [0, 10] as const;

describe("B8-SET-010 to B8-SET-021 general and simulation", () => {
  it("B8-SET-010 general.language is one of the locales with a catalogue, factory en", () => {
    choice("general.language", "en", B8_LANGUAGES);
    expect(B8_LANGUAGES).toEqual(["en", "cs", "uk"]);
  });

  it("B8-SET-011 general.profileName is 1 to 16 characters, factory Adult ICU", () => {
    expectSetting({
      path: "general.profileName",
      factory: "Adult ICU",
      allowed: ["A", "x".repeat(16), "Ward 3 ICU"],
      rejected: ["", "x".repeat(17), 5, null, undefined],
    });
  });

  it("B8-SET-011 OQ-1421 counts characters as the string schema does (code points) and keeps spaces as they are", () => {
    expect(accepts("general.profileName", "\u{1F600}".repeat(16))).toBe(true);
    expect(accepts("general.profileName", "\u{1F600}".repeat(17))).toBe(false);
    const padded = withValue(factoryProfile, "general.profileName", "  ICU  ");
    expect(valueAt(SetupProfileSchema.parse(padded), "general.profileName")).toBe("  ICU  ");
    expect(accepts("general.profileName", "  ")).toBe(true);
  });

  it("B8-SET-020 simulation.mains is a boolean, factory on", () => {
    toggle("simulation.mains", true);
  });

  it("B8-SET-021 simulation.startMode is realistic or instant, factory realistic", () => {
    choice("simulation.startMode", "realistic", ["realistic", "instant"]);
  });
});

describe("B8-SET-100 to B8-SET-141 monitoring", () => {
  it("B8-SET-100 ecg.ecg1Lead lists the twelve leads, factory II", () => {
    choice("ecg.ecg1Lead", "II", B8_ECG_LEADS);
    expect(B8_ECG_LEADS).toHaveLength(12);
    expect(accepts("ecg.ecg1Lead", "V7")).toBe(false);
    expect(accepts("ecg.ecg1Lead", "avr")).toBe(false);
  });

  it("B8-SET-101 ecg.ecg2Lead lists the twelve leads, factory V1", () => {
    choice("ecg.ecg2Lead", "V1", B8_ECG_LEADS);
    expect(accepts("ecg.ecg2Lead", "V7")).toBe(false);
  });

  it("B8-SET-102 ecg.ecg3Lead lists the twelve leads, factory aVL", () => {
    choice("ecg.ecg3Lead", "aVL", B8_ECG_LEADS);
    expect(accepts("ecg.ecg3Lead", "V0")).toBe(false);
  });

  it("B8-SET-103 ecg.size is 0.5x, 1x, 2x or 4x, factory 1x", () => {
    choice("ecg.size", "1x", ["0.5x", "1x", "2x", "4x"]);
    expect(accepts("ecg.size", "8x")).toBe(false);
  });

  it("B8-SET-104 ecg.hemoSweepSpeedMmPerS is 6.25, 12.5, 25 or 50, factory 25", () => {
    expectSetting({
      path: "ecg.hemoSweepSpeedMmPerS",
      factory: 25,
      allowed: [6.25, 12.5, 50],
      rejected: [0, 5, 6, 24, 100, "25", null],
    });
  });

  it("B8-SET-105 ecg.beatVolume is 0 to 10, factory 0", () => {
    range("ecg.beatVolume", 0, 0, 10);
  });

  it("B8-SET-106 ecg.beatSource is primaryHr, ecg or pleth, factory primaryHr", () => {
    choice("ecg.beatSource", "primaryHr", ["primaryHr", "ecg", "pleth"]);
  });

  it("B8-SET-107 ecg.primaryHrSource is auto, ecg or pleth, factory auto", () => {
    choice("ecg.primaryHrSource", "auto", ["auto", "ecg", "pleth"]);
    expect(accepts("ecg.primaryHrSource", "AUTO")).toBe(false);
  });

  it("B8-SET-110 spo2.size is 1x, 2x, 4x or 8x, factory 1x", () => {
    choice("spo2.size", "1x", ["1x", "2x", "4x", "8x"]);
    expect(accepts("spo2.size", "0.5x")).toBe(false);
  });

  it("B8-SET-111 spo2.showPulseRate is a boolean, factory on", () => {
    toggle("spo2.showPulseRate", true);
  });

  it("B8-SET-112 spo2.averagingS is 2, 4, 8, 10, 12, 14 or 16 seconds, factory 8", () => {
    expectSetting({
      path: "spo2.averagingS",
      factory: 8,
      allowed: [2, 4, 10, 12, 14, 16],
      rejected: [0, 1, 3, 6, 18, "8", null],
    });
  });

  it("B8-SET-113 spo2.variableBeatToneSource is spo2 or off, factory off", () => {
    choice("spo2.variableBeatToneSource", "off", ["spo2", "off"]);
    expect(accepts("spo2.variableBeatToneSource", "spo2(2)")).toBe(false);
  });

  it("B8-SET-120 nibp.cycleTimeMin is one of the 13 cycle times, factory 15", () => {
    expectSetting({
      path: "nibp.cycleTimeMin",
      factory: 15,
      allowed: B8_NIBP_CYCLE_TIMES_MIN,
      rejected: [0, 0.5, 1.5, 6, 25, 90, 241, 480, "15", null],
    });
    expect(B8_NIBP_CYCLE_TIMES_MIN).toEqual([1, 2, 2.5, 3, 4, 5, 10, 15, 20, 30, 60, 120, 240]);
  });

  it("B8-SET-121 nibp.completedVolume is 0 to 10, factory 3", () => {
    range("nibp.completedVolume", 3, 0, 10);
  });

  it("B8-SET-122 nibp.displayFormat is sysDiaMean or meanSysDia, factory sysDiaMean", () => {
    choice("nibp.displayFormat", "sysDiaMean", ["sysDiaMean", "meanSysDia"]);
  });

  it("B8-SET-123 nibp.cuffSize is adult only, factory adult", () => {
    expectSetting({
      path: "nibp.cuffSize",
      factory: "adult",
      allowed: [],
      rejected: ["child", "neonate", "Adult", "", null],
    });
  });

  it("B8-SET-124 nibp.autoInitialInflate is a boolean, factory on", () => {
    toggle("nibp.autoInitialInflate", true);
  });

  it("B8-SET-125 nibp.initPressureMmHg is 100 to 250 in steps of 5, factory 135", () => {
    expectSetting({
      path: "nibp.initPressureMmHg",
      factory: 135,
      allowed: [100, 105, 250],
      rejected: [95, 255, 101, 137, 247, 135.5, "135", null],
    });
  });

  it("B8-SET-130 co2.scaleMaxMmHg is 50, 75 or 100, factory 50", () => {
    expectSetting({
      path: "co2.scaleMaxMmHg",
      factory: 50,
      allowed: [75, 100],
      rejected: [0, 25, 51, 60, 150, "50", null],
    });
  });

  it("B8-SET-131 co2.sweepSpeedMmPerS is 0.625, 6.25, 12.5, 25 or 50, factory 6.25", () => {
    expectSetting({
      path: "co2.sweepSpeedMmPerS",
      factory: 6.25,
      allowed: [0.625, 12.5, 25, 50],
      rejected: [0, 0.6, 3.13, 100, "6.25", null],
    });
  });

  it("B8-SET-140 temperature.measurement is a boolean, factory on", () => {
    toggle("temperature.measurement", true);
  });

  it("B8-SET-141 temperature.label lists the 13 labels, factory T1", () => {
    choice("temperature.label", "T1", B8_TEMPERATURE_LABELS);
    expect(B8_TEMPERATURE_LABELS).toHaveLength(13);
    expect(accepts("temperature.label", "T2")).toBe(false);
    expect(accepts("temperature.label", "t1")).toBe(false);
  });
});

describe("B8-SET-200 to B8-SET-211 alarm limits", () => {
  it("B8-SET-200 alarms.hr is on/off and 30 to 240 in steps of 5 or off, factory on 50 to 150", () => {
    expectLimits({
      path: "alarms.hr",
      partner: "alarms.hrCritical",
      factory: { enabled: true, low: 50, high: 150 },
      min: 30,
      max: 240,
      step: 5,
    });
  });

  it("B8-SET-201 alarms.hrCritical has the range of alarms.hr, factory on 40 to 180", () => {
    expectLimits({
      path: "alarms.hrCritical",
      partner: "alarms.hr",
      factory: { enabled: true, low: 40, high: 180 },
      min: 30,
      max: 240,
      step: 5,
    });
  });

  it("B8-SET-201 the critical HR limits stay outside the HR limits, off is always allowed", () => {
    const hr = { enabled: true, low: 60, high: 140 };
    const base = withValue(factoryProfile, "alarms.hr", hr);
    const parses = (critical: unknown): boolean =>
      SetupProfileSchema.safeParse(withValue(base, "alarms.hrCritical", critical)).success;
    expect(parses({ enabled: true, low: 55, high: 145 })).toBe(true);
    expect(parses({ enabled: true, low: 65, high: 145 })).toBe(false);
    expect(parses({ enabled: true, low: 55, high: 135 })).toBe(false);
    expect(parses({ enabled: true, low: "off", high: "off" })).toBe(true);
    expect(parses({ enabled: false, low: 100, high: 105 })).toBe(false);
    const basicOff = withValue(factoryProfile, "alarms.hr", {
      enabled: true,
      low: "off",
      high: 90,
    });
    expect(
      SetupProfileSchema.safeParse(
        withValue(basicOff, "alarms.hrCritical", { enabled: true, low: 200, high: 95 }),
      ).success,
    ).toBe(false);
    expect(
      SetupProfileSchema.safeParse(
        withValue(basicOff, "alarms.hrCritical", { enabled: true, low: 200, high: 200 }),
      ).success,
    ).toBe(false);
    expect(
      SetupProfileSchema.safeParse(
        withValue(basicOff, "alarms.hrCritical", { enabled: true, low: 30, high: 100 }),
      ).success,
    ).toBe(true);
  });

  it("B8-SET-201 OQ-1420 a critical limit equal to its basic limit counts as outside", () => {
    expect(accepts("alarms.hrCritical", { enabled: true, low: 50, high: 150 })).toBe(true);
    expect(accepts("alarms.hrCritical", { enabled: true, low: 55, high: 150 })).toBe(false);
    expect(accepts("alarms.hrCritical", { enabled: true, low: 50, high: 145 })).toBe(false);
  });

  it("B8-SET-202 alarms.spo2 is on/off and 30 to 100 in steps of 1 or off, factory on 90 and off", () => {
    expectLimits({
      path: "alarms.spo2",
      partner: "alarms.spo2Critical",
      factory: { enabled: true, low: 90, high: "off" },
      min: 30,
      max: 100,
      step: 1,
    });
  });

  it("B8-SET-203 alarms.spo2Critical has the range of alarms.spo2, factory on 88 and off", () => {
    expectLimits({
      path: "alarms.spo2Critical",
      partner: "alarms.spo2",
      factory: { enabled: true, low: 88, high: "off" },
      min: 30,
      max: 100,
      step: 1,
    });
  });

  it("B8-SET-203 the critical SpO2 limits stay outside the SpO2 limits", () => {
    expect(accepts("alarms.spo2Critical", { enabled: true, low: 90, high: "off" })).toBe(true);
    expect(accepts("alarms.spo2Critical", { enabled: true, low: 91, high: "off" })).toBe(false);
    expect(accepts("alarms.spo2Critical", { enabled: true, low: 85, high: 100 })).toBe(true);
    const bounded = withValue(factoryProfile, "alarms.spo2", { enabled: true, low: 90, high: 99 });
    expect(
      SetupProfileSchema.safeParse(
        withValue(bounded, "alarms.spo2Critical", { enabled: true, low: 88, high: 98 }),
      ).success,
    ).toBe(false);
    expect(
      SetupProfileSchema.safeParse(
        withValue(bounded, "alarms.spo2Critical", { enabled: true, low: 88, high: 100 }),
      ).success,
    ).toBe(true);
  });

  it("B8-SET-204 alarms.prSpo2 is on/off and 30 to 240 in steps of 5 or off, factory off 50 to 150", () => {
    expectLimits({
      path: "alarms.prSpo2",
      factory: { enabled: false, low: 50, high: 150 },
      min: 30,
      max: 240,
      step: 5,
    });
  });

  it("B8-SET-205 alarms.nibpSys is on/off and 10 to 250 in steps of 5 or off, factory on 80 to 180", () => {
    expectLimits({
      path: "alarms.nibpSys",
      factory: { enabled: true, low: 80, high: 180 },
      min: 10,
      max: 250,
      step: 5,
    });
  });

  it("B8-SET-206 alarms.nibpMean has the range of alarms.nibpSys, factory on 60 to 140", () => {
    expectLimits({
      path: "alarms.nibpMean",
      factory: { enabled: true, low: 60, high: 140 },
      min: 10,
      max: 250,
      step: 5,
    });
  });

  it("B8-SET-207 alarms.nibpDia has the range of alarms.nibpSys, factory on 40 to 100", () => {
    expectLimits({
      path: "alarms.nibpDia",
      factory: { enabled: true, low: 40, high: 100 },
      min: 10,
      max: 250,
      step: 5,
    });
  });

  it("B8-SET-208 alarms.etco2 is on/off and 1 to 99 in steps of 1 or off, factory on 30 to 45", () => {
    expectLimits({
      path: "alarms.etco2",
      factory: { enabled: true, low: 30, high: 45 },
      min: 1,
      max: 99,
      step: 1,
    });
  });

  it("B8-SET-209 alarms.rrCo2 is on/off and 1 to 60 in steps of 1 or off, factory on 8 to 30", () => {
    expectLimits({
      path: "alarms.rrCo2",
      factory: { enabled: true, low: 8, high: 30 },
      min: 1,
      max: 60,
      step: 1,
    });
  });

  it("B8-SET-210 alarms.t1 is on/off and 25.0 to 45.0 in steps of 0.1 or off, factory on 36.0 to 39.0", () => {
    expectLimits({
      path: "alarms.t1",
      factory: { enabled: true, low: 36, high: 39 },
      min: 25,
      max: 45,
      step: 0.1,
    });
    expect(accepts("alarms.t1", { enabled: true, low: 36.1, high: 38.9 })).toBe(true);
    expect(accepts("alarms.t1", { enabled: true, low: 36.05, high: 38.9 })).toBe(false);
    expect(accepts("alarms.t1", { enabled: true, low: 24.9, high: 38.9 })).toBe(false);
    expect(accepts("alarms.t1", { enabled: true, low: 36.1, high: 45.1 })).toBe(false);
  });

  it("B8-SET-211 alarms.apneaLimitS is 10 to 60 seconds in steps of 5, factory 20", () => {
    expectSetting({
      path: "alarms.apneaLimitS",
      factory: 20,
      allowed: [10, 15, 60],
      rejected: [5, 65, 12, 20.5, "20", null],
    });
  });
});

const PRIORITIES = ["high", "medium", "low"] as const;

/** A priority setting: the factory value, the allowed priorities and the others refused. */
function priority(field: string, factory: string, allowed: readonly string[]): void {
  expectSetting({
    path: `alarms.priority.${field}`,
    factory,
    allowed,
    rejected: [...PRIORITIES.filter((value) => !allowed.includes(value)), "", "urgent", "HIGH"],
  });
}

describe("B8-SET-212 to B8-SET-231 alarm priorities and settings", () => {
  it("B8-SET-212 alarms.priority.tachy is high, medium or low, factory medium", () => {
    priority("tachy", "medium", PRIORITIES);
  });

  it("B8-SET-213 alarms.priority.brady is high, medium or low, factory medium", () => {
    priority("brady", "medium", PRIORITIES);
  });

  it("B8-SET-214 alarms.priority.vTach is high, medium or low, factory high", () => {
    priority("vTach", "high", PRIORITIES);
  });

  it("B8-SET-215 alarms.priority.leadsOff is high, medium or low, factory medium", () => {
    priority("leadsOff", "medium", PRIORITIES);
  });

  it("B8-SET-216 alarms.priority.spo2High is high or medium, factory medium", () => {
    priority("spo2High", "medium", ["high", "medium"]);
  });

  it("B8-SET-217 alarms.priority.spo2Low is high or medium, factory medium", () => {
    priority("spo2Low", "medium", ["high", "medium"]);
  });

  it("B8-SET-218 alarms.priority.spo2ProbeOff is medium or low, factory medium", () => {
    priority("spo2ProbeOff", "medium", ["medium", "low"]);
  });

  it("B8-SET-219 alarms.priority.nibp is high, medium or low, factory medium", () => {
    priority("nibp", "medium", PRIORITIES);
  });

  it("B8-SET-220 alarms.priority.co2 is high or medium, factory medium", () => {
    priority("co2", "medium", ["high", "medium"]);
  });

  it("B8-SET-221 alarms.priority.rrCo2 is high or medium, factory medium", () => {
    priority("rrCo2", "medium", ["high", "medium"]);
  });

  it("B8-SET-222 alarms.priority.apneaCo2 is high or medium, factory high", () => {
    priority("apneaCo2", "high", ["high", "medium"]);
  });

  it("B8-SET-223 alarms.priority.temperature is high, medium or low, factory medium", () => {
    priority("temperature", "medium", PRIORITIES);
  });

  it("B8-SET-224 alarms.volumeHighMedium is 1 to 10, factory 7", () => {
    expectSetting({
      path: "alarms.volumeHighMedium",
      factory: 7,
      allowed: [1, 10],
      rejected: [0, 11, 5.5, "7", null],
    });
  });

  it("B8-SET-225 alarms.volumeLow is 1 to 10, factory 7", () => {
    expectSetting({
      path: "alarms.volumeLow",
      factory: 7,
      allowed: [1, 10],
      rejected: [0, 11, 5.5, "7", null],
    });
  });

  it("B8-SET-226 alarms.lightPercent is 10 to 100 in steps of 10, factory 100", () => {
    expectSetting({
      path: "alarms.lightPercent",
      factory: 100,
      allowed: [10, 20, 50],
      rejected: [0, 5, 15, 110, 95, "100", null],
    });
  });

  it("B8-SET-227 alarms.audioOffGroup is none, apnea, ecg, apneaEcg or all, factory none", () => {
    choice("alarms.audioOffGroup", "none", ["none", "apnea", "ecg", "apneaEcg", "all"]);
  });

  it("B8-SET-228 alarms.pauseExtendedMin is 2 or 5, factory 2", () => {
    expectSetting({
      path: "alarms.pauseExtendedMin",
      factory: 2,
      allowed: [5],
      rejected: [0, 1, 3, 10, "2", null],
    });
  });

  it("B8-SET-229 alarms.latching is highOnly, all or none, factory highOnly", () => {
    choice("alarms.latching", "highOnly", ["highOnly", "all", "none"]);
  });

  it("B8-SET-230 alarms.techDeactivation is a boolean, factory on", () => {
    toggle("alarms.techDeactivation", true);
  });

  it("B8-SET-231 alarms.lowToneRepeat is once or every25s, factory once", () => {
    choice("alarms.lowToneRepeat", "once", ["once", "every25s"]);
  });
});

describe("B8-SET-300 to B8-SET-350 sounds and 12-lead", () => {
  it("B8-SET-300 sounds.touchVolume is 0 to 10, factory 0", () => {
    range("sounds.touchVolume", 0, VOLUMES[0], VOLUMES[1]);
  });

  it("B8-SET-301 sounds.alarmToneSet is legacy only, factory legacy", () => {
    expectSetting({
      path: "sounds.alarmToneSet",
      factory: "legacy",
      allowed: [],
      rejected: ["iec", "IEC", "Legacy", "", null],
    });
  });

  it("B8-SET-303 sounds.reminderVolume is 1 to 10, factory 5", () => {
    expectSetting({
      path: "sounds.reminderVolume",
      factory: 5,
      allowed: [1, 10],
      rejected: [0, 11, 2.5, "5", null],
    });
  });

  it("B8-SET-350 twelveLead.patientDataRequired is a boolean, factory off", () => {
    toggle("twelveLead.patientDataRequired", false);
  });
});

/** The fields of each group, in the order of the rows of their chapters (B8-SET-006). */
const GROUP_FIELDS: readonly (readonly [string, readonly string[]])[] = [
  ["general", ["language", "profileName"]],
  [
    "ecg",
    [
      "ecg1Lead",
      "ecg2Lead",
      "ecg3Lead",
      "size",
      "hemoSweepSpeedMmPerS",
      "beatVolume",
      "beatSource",
      "primaryHrSource",
    ],
  ],
  ["spo2", ["size", "showPulseRate", "averagingS", "variableBeatToneSource"]],
  [
    "nibp",
    [
      "cycleTimeMin",
      "completedVolume",
      "displayFormat",
      "cuffSize",
      "autoInitialInflate",
      "initPressureMmHg",
    ],
  ],
  ["co2", ["scaleMaxMmHg", "sweepSpeedMmPerS"]],
  ["temperature", ["measurement", "label"]],
  [
    "alarms",
    [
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
      "apneaLimitS",
      "priority",
      "volumeHighMedium",
      "volumeLow",
      "lightPercent",
      "audioOffGroup",
      "pauseExtendedMin",
      "latching",
      "techDeactivation",
      "lowToneRepeat",
    ],
  ],
  ["sounds", ["touchVolume", "alarmToneSet", "reminderVolume"]],
  ["twelveLead", ["patientDataRequired"]],
  ["simulation", ["mains", "startMode"]],
];

describe("B8-SET-005 to B8-SET-007 structure of the profile", () => {
  it("B8-SET-005 has the groups in this order", () => {
    expect(Object.keys(SetupProfileSchema.shape)).toEqual([
      "general",
      "ecg",
      "spo2",
      "nibp",
      "co2",
      "temperature",
      "alarms",
      "sounds",
      "twelveLead",
      "simulation",
    ]);
    expect(Object.keys(factoryProfile)).toEqual(Object.keys(SetupProfileSchema.shape));
  });

  it("B8-SET-005 is strict at every level: an unknown group or field is refused", () => {
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, extra: {} }).success).toBe(false);
    for (const [group] of GROUP_FIELDS) {
      expect(accepts(`${group}.extra`, 1), `${group}.extra`).toBe(false);
    }
    expect(accepts("alarms.priority.extra", "high")).toBe(false);
  });

  it("B8-SET-005 refuses a profile with a missing group or a missing field", () => {
    for (const [group, fields] of GROUP_FIELDS) {
      const without = Object.fromEntries(
        Object.entries(factoryProfile).filter(([key]) => key !== group),
      );
      expect(SetupProfileSchema.safeParse(without).success, group).toBe(false);
      for (const field of fields) {
        expect(accepts(`${group}.${field}`, undefined), `${group}.${field}`).toBe(false);
      }
    }
  });

  it("B8-SET-006 each group holds exactly the fields of the rows of its chapter", () => {
    for (const [group, fields] of GROUP_FIELDS) {
      expect(Object.keys(RecordSchema.parse(valueAt(factoryProfile, group)))).toEqual(fields);
    }
  });

  it("B8-SET-007 has no display group: a profile with one is refused", () => {
    expect(Object.keys(SetupProfileSchema.shape)).not.toContain("display");
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, display: {} }).success).toBe(false);
    expect(
      SetupProfileSchema.safeParse({ ...factoryProfile, display: { colours: "default" } }).success,
    ).toBe(false);
  });
});

/** The value of every leaf of a profile by dotted path; a limit object and a priority are leaves. */
function leaves(value: unknown, prefix = ""): ReadonlyMap<string, unknown> {
  const parsed = RecordSchema.safeParse(value);
  if (!parsed.success || "enabled" in parsed.data) {
    return new Map([[prefix, value]]);
  }
  const entries = Object.entries(parsed.data).flatMap(([key, child]) => [
    ...leaves(child, prefix === "" ? key : `${prefix}.${key}`),
  ]);
  return new Map(entries);
}

/** The dotted paths of the leaves whose values differ between two profiles. */
function differences(left: unknown, right: unknown): readonly string[] {
  const other = leaves(right);
  return [...leaves(left)]
    .filter(([path, value]) => JSON.stringify(value) !== JSON.stringify(other.get(path)))
    .map(([path]) => path);
}

describe("B8-SET-040 to B8-SET-042 built-in profiles", () => {
  it("B8-SET-040 factory is the factory column of every configuration table", () => {
    const expected: Readonly<Record<string, unknown>> = {
      "general.language": "en",
      "general.profileName": "Adult ICU",
      "ecg.ecg1Lead": "II",
      "ecg.ecg2Lead": "V1",
      "ecg.ecg3Lead": "aVL",
      "ecg.size": "1x",
      "ecg.hemoSweepSpeedMmPerS": 25,
      "ecg.beatVolume": 0,
      "ecg.beatSource": "primaryHr",
      "ecg.primaryHrSource": "auto",
      "spo2.size": "1x",
      "spo2.showPulseRate": true,
      "spo2.averagingS": 8,
      "spo2.variableBeatToneSource": "off",
      "nibp.cycleTimeMin": 15,
      "nibp.completedVolume": 3,
      "nibp.displayFormat": "sysDiaMean",
      "nibp.cuffSize": "adult",
      "nibp.autoInitialInflate": true,
      "nibp.initPressureMmHg": 135,
      "co2.scaleMaxMmHg": 50,
      "co2.sweepSpeedMmPerS": 6.25,
      "temperature.measurement": true,
      "temperature.label": "T1",
      "alarms.hr": { enabled: true, high: 150, low: 50 },
      "alarms.hrCritical": { enabled: true, high: 180, low: 40 },
      "alarms.spo2": { enabled: true, high: "off", low: 90 },
      "alarms.spo2Critical": { enabled: true, high: "off", low: 88 },
      "alarms.prSpo2": { enabled: false, high: 150, low: 50 },
      "alarms.nibpSys": { enabled: true, high: 180, low: 80 },
      "alarms.nibpMean": { enabled: true, high: 140, low: 60 },
      "alarms.nibpDia": { enabled: true, high: 100, low: 40 },
      "alarms.etco2": { enabled: true, high: 45, low: 30 },
      "alarms.rrCo2": { enabled: true, high: 30, low: 8 },
      "alarms.t1": { enabled: true, high: 39, low: 36 },
      "alarms.apneaLimitS": 20,
      "alarms.priority.tachy": "medium",
      "alarms.priority.brady": "medium",
      "alarms.priority.vTach": "high",
      "alarms.priority.leadsOff": "medium",
      "alarms.priority.spo2High": "medium",
      "alarms.priority.spo2Low": "medium",
      "alarms.priority.spo2ProbeOff": "medium",
      "alarms.priority.nibp": "medium",
      "alarms.priority.co2": "medium",
      "alarms.priority.rrCo2": "medium",
      "alarms.priority.apneaCo2": "high",
      "alarms.priority.temperature": "medium",
      "alarms.volumeHighMedium": 7,
      "alarms.volumeLow": 7,
      "alarms.lightPercent": 100,
      "alarms.audioOffGroup": "none",
      "alarms.pauseExtendedMin": 2,
      "alarms.latching": "highOnly",
      "alarms.techDeactivation": true,
      "alarms.lowToneRepeat": "once",
      "sounds.touchVolume": 0,
      "sounds.alarmToneSet": "legacy",
      "sounds.reminderVolume": 5,
      "twelveLead.patientDataRequired": false,
      "simulation.mains": true,
      "simulation.startMode": "realistic",
    };
    expect(Object.fromEntries(leaves(factoryProfile))).toEqual(expected);
    expect(SetupProfileSchema.safeParse(factoryProfile).success).toBe(true);
  });

  it("B8-SET-041 als-training differs from factory in the start mode, the profile name and the beat volume only", () => {
    expect(differences(alsTrainingProfile, factoryProfile)).toEqual([
      "general.profileName",
      "ecg.beatVolume",
      "simulation.startMode",
    ]);
    expect(alsTrainingProfile.simulation.startMode).toBe("instant");
    expect(alsTrainingProfile.general.profileName).toBe("ALS Training");
    expect(alsTrainingProfile.ecg.beatVolume).toBe(5);
    expect(alsTrainingProfile.alarms).toEqual(factoryProfile.alarms);
    expect(SetupProfileSchema.safeParse(alsTrainingProfile).success).toBe(true);
  });

  it("B8-SET-042 alarm-training is als-training with tighter limits and its own name", () => {
    expect(differences(alarmTrainingProfile, alsTrainingProfile)).toEqual([
      "general.profileName",
      "alarms.hr",
      "alarms.spo2",
      "alarms.nibpSys",
      "alarms.rrCo2",
      "alarms.t1",
    ]);
    expect(alarmTrainingProfile.general.profileName).toBe("Alarm Training");
    expect(alarmTrainingProfile.alarms.hr).toEqual({ enabled: true, low: 60, high: 100 });
    expect(alarmTrainingProfile.alarms.spo2).toEqual({ enabled: true, low: 94, high: "off" });
    expect(alarmTrainingProfile.alarms.nibpSys).toEqual({ enabled: true, low: 100, high: 160 });
    expect(alarmTrainingProfile.alarms.rrCo2).toEqual({ enabled: true, low: 10, high: 24 });
    expect(alarmTrainingProfile.alarms.t1).toEqual({ enabled: true, low: 36, high: 38 });
    expect(SetupProfileSchema.safeParse(alarmTrainingProfile).success).toBe(true);
  });

  it("B8-SET-042 alarm-training keeps the EtCO2 limits and the critical limits of factory, outside the new limits", () => {
    const { alarms } = alarmTrainingProfile;
    expect(alarms.etco2).toEqual(factoryProfile.alarms.etco2);
    expect(alarms.hrCritical).toEqual(factoryProfile.alarms.hrCritical);
    expect(alarms.spo2Critical).toEqual(factoryProfile.alarms.spo2Critical);
    expect(alarms.hrCritical.low).toBeLessThanOrEqual(Number(alarms.hr.low));
    expect(alarms.hrCritical.high).toBeGreaterThanOrEqual(Number(alarms.hr.high));
    expect(alarms.spo2Critical.low).toBeLessThanOrEqual(Number(alarms.spo2.low));
  });

  it("B8-SET-004 lists factory, als-training and alarm-training with kebab-case ids, per model", () => {
    expect(Object.keys(monitorB8SetupProfiles)).toEqual([
      "factory",
      "als-training",
      "alarm-training",
    ]);
    expect(builtinSetupProfilesOf("monitor-b8").map((entry) => entry.id)).toEqual(
      Object.keys(monitorB8SetupProfiles),
    );
    expect(builtinSetupProfilesOf("monitor-b8")[0]?.id).toBe(FACTORY_SETUP_PROFILE_ID);
    expect(findBuiltinSetupProfile("monitor-b8", FACTORY_SETUP_PROFILE_ID)?.profile).toBe(
      factoryProfile,
    );
  });

  it("B8-SET-041 als-training exists for MonitorB8, as the control panel asks for it as the default", () => {
    const entry = builtinSetupProfilesOf("monitor-b8").find((item) => item.id === "als-training");
    expect(entry?.profile).toBe(alsTrainingProfile);
  });
});

describe("the helpers of the value lists", () => {
  it("B8-SET-125 steppedInt counts the step from the lowest value", () => {
    const schema = steppedInt(100, 250, 5);
    expect(schema.safeParse(100).success).toBe(true);
    expect(schema.safeParse(102).success).toBe(false);
    expect(schema.safeParse(255).success).toBe(false);
  });

  it("B8-SET-210 steppedNumber counts decimal steps without floating point noise", () => {
    const schema = steppedNumber(25, 45, 0.1);
    for (const value of [25, 25.1, 36.6, 37.3, 38.7, 45]) {
      expect(schema.safeParse(value).success, String(value)).toBe(true);
    }
    for (const value of [24.9, 45.1, 36.55, 36.05]) {
      expect(schema.safeParse(value).success, String(value)).toBe(false);
    }
  });
});
