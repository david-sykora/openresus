import { expect } from "vitest";
import { z } from "zod";

import { factoryProfile } from "./setup-factory.js";
import { SetupProfileSchema } from "./setup-profile.js";

const RecordSchema = z.record(z.string(), z.unknown());

/** The value at a dotted path of a plain object, or `undefined`. */
export function valueAt(root: unknown, path: string): unknown {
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
export function withValue(root: unknown, path: string, value: unknown): unknown {
  const [head, ...rest] = path.split(".");
  const parsed = RecordSchema.parse(root);
  const key = head ?? "";
  const next =
    rest.length === 0
      ? value
      : withValue(new Map(Object.entries(parsed)).get(key), rest.join("."), value);
  return { ...parsed, ...Object.fromEntries([[key, next]]) };
}

/** A change of the factory profile: a dotted path and its new value. */
export interface Patch {
  readonly path: string;
  readonly value: unknown;
}

/** A copy of the factory profile with every patch applied in order. */
export function patched(...patches: readonly Patch[]): unknown {
  return patches.reduce<unknown>(
    (profile, patch) => withValue(profile, patch.path, patch.value),
    factoryProfile,
  );
}

/** Whether the schema accepts the factory profile with the value at `path` replaced. */
export function accepts(path: string, value: unknown): boolean {
  return SetupProfileSchema.safeParse(withValue(factoryProfile, path, value)).success;
}

/** Whether the schema accepts the profile of the patches. */
export function acceptsPatched(...patches: readonly Patch[]): boolean {
  return SetupProfileSchema.safeParse(patched(...patches)).success;
}

/** A profile field of the configuration tables of the specification: its row, path and factory value. */
export interface SetRow {
  readonly id: string;
  readonly path: string;
  readonly factory: unknown;
}

const BATTERY_FACTORY = { kind: "charged", chargePercent: 100 } as const;

const LIMITS_HR = {
  enabled: true,
  level: "medium",
  adu: { high: 120, low: 50 },
  ped: { high: 160, low: 75 },
} as const;

function row(id: string, path: string, factory: unknown): SetRow {
  return { id, path, factory };
}

/** Every profile field with its SET row and factory value: the configuration tables of the specification as data (D3-SET-006). */
export const SET_ROWS: readonly SetRow[] = [
  row("D3-SET-010", "general.language", "en"),
  row("D3-SET-011", "general.patientCategory", "adult"),
  row("D3-SET-012", "general.profileName", "Factory"),
  row("D3-SET-013", "general.dateFormat", "yyyy-mm-dd"),
  row("D3-SET-020", "display.highContrast", false),
  row("D3-SET-021", "display.brightness", 8),
  row("D3-SET-160", "display.wave2ThreeLead", "pleth"),
  row("D3-SET-161", "display.wave3ThreeLead", "co2"),
  row("D3-SET-162", "display.wave2FiveLead", "ecg2"),
  row("D3-SET-163", "display.wave3FiveLead", "pleth"),
  row("D3-SET-100", "ecg.leadSet", "threeLead"),
  row("D3-SET-101", "ecg.ecg1Lead", "II"),
  row("D3-SET-102", "ecg.ecg2Lead", "V"),
  row("D3-SET-103", "ecg.gain", "x1"),
  row("D3-SET-104", "ecg.sweepMmPerS", 25),
  row("D3-SET-105", "ecg.bandwidth", "therapy"),
  row("D3-SET-106", "ecg.notchHz", 50),
  row("D3-SET-107", "ecg.qrsVolume", 2),
  row("D3-SET-108", "ecg.paced", false),
  row("D3-SET-109", "ecg.arrhythmia", false),
  row("D3-SET-110", "ecg.asystoleDelayS", 5),
  row("D3-SET-111", "ecg.vtachRateBpm", 130),
  row("D3-SET-112", "ecg.vbrdRateBpm", 40),
  row("D3-SET-113", "ecg.extremeTachyAduBpm", 160),
  row("D3-SET-114", "ecg.extremeTachyPedBpm", 180),
  row("D3-SET-115", "ecg.extremeBradyAduBpm", 35),
  row("D3-SET-116", "ecg.extremeBradyPedBpm", 50),
  row("D3-SET-130", "spo2.sweepMmPerS", 25),
  row("D3-SET-131", "spo2.sensitivity", "med"),
  row("D3-SET-132", "spo2.nibpSimul", false),
  row("D3-SET-140", "nibp.interval", "manual"),
  row("D3-SET-150", "co2.unit", "mmHg"),
  row("D3-SET-151", "co2.sweepMmPerS", 6.25),
  row("D3-SET-152", "co2.scaleMmHg", 50),
  row("D3-SET-153", "co2.scaleKpa", 7),
  row("D3-SET-154", "co2.apneaTimeS", 20),
  row("D3-SET-155", "co2.waveType", "draw"),
  row("D3-SET-035", "alarms.noBatteryStatusIndicator", true),
  row("D3-SET-200", "alarms.hr", LIMITS_HR),
  row("D3-SET-201", "alarms.pr", { ...LIMITS_HR, enabled: false }),
  row("D3-SET-202", "alarms.spo2", {
    enabled: true,
    level: "medium",
    adu: { high: 100, low: 90 },
    ped: { high: 100, low: 90 },
  }),
  row("D3-SET-203", "alarms.spo2Desat", { adu: 80, ped: 80 }),
  row("D3-SET-204", "alarms.nibpSys", {
    enabled: true,
    level: "medium",
    adu: { high: 160, low: 90 },
    ped: { high: 120, low: 70 },
  }),
  row("D3-SET-205", "alarms.nibpMean", {
    enabled: true,
    level: "medium",
    adu: { high: 110, low: 60 },
    ped: { high: 90, low: 50 },
  }),
  row("D3-SET-206", "alarms.nibpDia", {
    enabled: true,
    level: "medium",
    adu: { high: 90, low: 50 },
    ped: { high: 70, low: 40 },
  }),
  row("D3-SET-207", "alarms.etco2", {
    enabled: true,
    level: "medium",
    adu: { high: 50, low: 25 },
    ped: { high: 50, low: 25 },
  }),
  row("D3-SET-208", "alarms.fico2", {
    enabled: true,
    level: "medium",
    adu: { high: 4 },
    ped: { high: 4 },
  }),
  row("D3-SET-209", "alarms.awrr", {
    enabled: true,
    level: "medium",
    adu: { high: 30, low: 8 },
    ped: { high: 30, low: 8 },
  }),
  row("D3-SET-211", "alarms.pauseTime", 2),
  row("D3-SET-212", "alarms.audioOff", "disabled"),
  row("D3-SET-213", "alarms.volume", 2),
  row("D3-SET-214", "alarms.reminderTone", false),
  row("D3-SET-215", "alarms.reminderVolume", "medium"),
  row("D3-SET-216", "alarms.latching", false),
  row("D3-SET-217", "alarms.showLimits", true),
  row("D3-SET-218", "alarms.ecgLeadOffLevel", "low"),
  row("D3-SET-219", "alarms.spo2SensorOffLevel", "low"),
  row("D3-SET-220", "alarms.toneIntervalHighS", 10),
  row("D3-SET-221", "alarms.toneIntervalMediumS", 20),
  row("D3-SET-222", "alarms.toneIntervalLowS", 20),
  row("D3-SET-300", "sounds.keyVolume", 2),
  row("D3-SET-030", "manual.therapyAccess", "direct"),
  row("D3-SET-031", "manual.therapyPassword", "0000"),
  row("D3-SET-450", "manual.defaultEnergyAdu", 200),
  row("D3-SET-451", "manual.defaultEnergyPed", 50),
  row("D3-SET-452", "manual.autoDisarmS", 60),
  row("D3-SET-453", "manual.monitorPara", "off"),
  row("D3-SET-454", "manual.chargeToneVolume", "med"),
  row("D3-SET-455", "manual.impedanceIndicator", false),
  row("D3-SET-456", "manual.maxEnergy", 360),
  row("D3-SET-490", "manual.syncAfterShock", false),
  row("D3-SET-491", "manual.remoteSync", false),
  row("D3-SET-400", "aed.shockSeries", 1),
  row("D3-SET-401", "aed.energyAdu1", 200),
  row("D3-SET-402", "aed.energyAdu2", 300),
  row("D3-SET-403", "aed.energyAdu3", 360),
  row("D3-SET-404", "aed.energyPed1", 50),
  row("D3-SET-405", "aed.energyPed2", 70),
  row("D3-SET-406", "aed.energyPed3", 100),
  row("D3-SET-407", "aed.autoDisarmS", 30),
  row("D3-SET-408", "aed.cprTimeS", 120),
  row("D3-SET-409", "aed.nsaAction", "cpr"),
  row("D3-SET-410", "aed.voicePrompts", true),
  row("D3-SET-411", "aed.voiceVolume", "high"),
  row("D3-SET-412", "aed.voicePromptIntervalS", 30),
  row("D3-SET-413", "aed.initialCprTimeS", "off"),
  row("D3-SET-500", "pacer.rate", 70),
  row("D3-SET-501", "pacer.output", 30),
  row("D3-SET-502", "pacer.outputStep", 5),
  row("D3-SET-503", "pacer.defaultMode", "demand"),
  row("D3-SET-504", "pacer.pulseWidth", 20),
  row("D3-SET-457", "cpr.metronome", true),
  row("D3-SET-458", "cpr.modeAdu", "30:2"),
  row("D3-SET-459", "cpr.modePed", "15:2"),
  row("D3-SET-040", "simulation.battery1", BATTERY_FACTORY),
  row("D3-SET-041", "simulation.mains", false),
  row("D3-SET-042", "simulation.therapyCable", true),
  row("D3-SET-460", "simulation.padImpedanceOhm", 80),
];

/** The factory value of a row by its path, from these tables. */
export function factoryOf(path: string): unknown {
  const found = SET_ROWS.find((entry) => entry.path === path);
  expect(found, `${path} is a row of the table`).toBeDefined();
  return found?.factory;
}

const NOT_A_BOOLEAN: readonly unknown[] = ["on", 1, 0, null, undefined, "true"];
const NOT_A_CHOICE: readonly unknown[] = ["", "other", 99, null, undefined, "ON"];

/** One row of the table: the factory value of the table in the factory profile, accepted values, refused values. */
export function expectSetting(
  path: string,
  allowed: readonly unknown[],
  rejected: readonly unknown[],
): void {
  const factory = factoryOf(path);
  expect(valueAt(factoryProfile, path)).toEqual(factory);
  expect(SetupProfileSchema.safeParse(factoryProfile).success).toBe(true);
  for (const value of [factory, ...allowed]) {
    expect(accepts(path, value), `${path} accepts ${JSON.stringify(value)}`).toBe(true);
  }
  for (const value of rejected) {
    expect(accepts(path, value), `${path} rejects ${JSON.stringify(value)}`).toBe(false);
  }
}

/** A boolean. */
export function toggle(path: string): void {
  expectSetting(path, [true, false], NOT_A_BOOLEAN);
}

/** A closed list of text values: every value accepted, others refused. */
export function choice(path: string, list: readonly unknown[]): void {
  expectSetting(path, list, [...NOT_A_CHOICE, ...list.map((item) => `${String(item)}x`)]);
}

/** A closed list of numbers: every value accepted, the listed others refused. */
export function numberChoice(
  path: string,
  list: readonly number[],
  rejected: readonly unknown[],
): void {
  expectSetting(path, list, [...rejected, "5", null, undefined]);
}

/** A whole-number range: both ends accepted, one beyond each end and a fraction refused. */
export function range(path: string, min: number, max: number): void {
  expectSetting(
    path,
    [min, max],
    [min - 1, max + 1, Math.floor((min + max) / 2) + 0.5, "5", null, undefined, Number.NaN],
  );
}

/** A whole-number range in steps: both ends and one step accepted; beyond the ends and off the step refused. */
export function stepped(path: string, min: number, max: number, step: number): void {
  expectSetting(
    path,
    [min, min + step, max],
    [min - step, max + step, min + 1, max - 1, min + 0.5, "5", null, undefined],
  );
}
