import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  FACTORY_SETUP_PROFILE_ID,
  builtinSetupProfilesOf,
  findBuiltinSetupProfile,
} from "../../setup-profile-registry.js";
import { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
import {
  aedTrainingProfile,
  alsTrainingProfile,
  monitorC3SetupProfiles,
} from "./setup-profiles.js";
import {
  C3_CO2_SCALES_MAX_MMHG,
  C3_CO2_SPEEDS_MM_PER_S,
  C3_CURVE_SPEEDS_MM_PER_S,
  C3_ECG_AMPLIFICATIONS,
  C3_ENERGIES_J,
  C3_NIBP_INTERVALS_MIN,
  C3_OXIMETRY_AVERAGINGS,
  steppedInt,
} from "./setup-values.js";

import type { SetupProfile } from "./setup-profile.js";

type Section = keyof SetupProfile;

/** The fields of one group of the factory profile, by name. */
function groupOf(section: Section): Readonly<Record<string, unknown>> {
  const entry = Object.entries(factoryProfile).find(([key]) => key === section);
  return z.record(z.string(), z.unknown()).parse(entry?.[1]);
}

/** Replaces one field of one group of the factory profile; the result is deliberately untyped. */
function withField(section: Section, field: string, value: unknown): unknown {
  const group = groupOf(section);
  return {
    ...factoryProfile,
    ...Object.fromEntries([[section, { ...group, ...Object.fromEntries([[field, value]]) }]]),
  };
}

function accepts(section: Section, field: string, value: unknown): boolean {
  return SetupProfileSchema.safeParse(withField(section, field, value)).success;
}

function fieldOf(section: Section, field: string): unknown {
  return Object.entries(groupOf(section)).find(([key]) => key === field)?.[1];
}

interface Setting {
  readonly section: Section;
  readonly field: string;
  readonly factory: unknown;
  readonly allowed: readonly unknown[];
  readonly rejected: readonly unknown[];
}

/** One row of the table: the factory default, every allowed value accepted, the rejected values refused. */
function expectSetting(setting: Setting): void {
  const { section, field } = setting;
  expect(fieldOf(section, field)).toEqual(setting.factory);
  expect(SetupProfileSchema.safeParse(factoryProfile).success).toBe(true);
  for (const value of [setting.factory, ...setting.allowed]) {
    expect(accepts(section, field, value), `${field} accepts ${JSON.stringify(value)}`).toBe(true);
  }
  for (const value of setting.rejected) {
    expect(accepts(section, field, value), `${field} rejects ${JSON.stringify(value)}`).toBe(false);
  }
}

const NOT_A_BOOLEAN: readonly unknown[] = ["on", 1, 0, null, undefined, "true"];
const BOOLEANS: readonly unknown[] = [true, false];

function toggle(section: Section, field: string, factory: boolean): void {
  expectSetting({ section, field, factory, allowed: BOOLEANS, rejected: NOT_A_BOOLEAN });
}

/** A list of numbers: the neighbours of every entry that are not entries are rejected. */
function strangers(values: readonly number[]): readonly unknown[] {
  const strange = values
    .flatMap((value) => [value - 1, value + 1])
    .filter((value) => !values.includes(value));
  return [...strange, String(values[0]), null];
}

/** A tone volume, 3 to 10, with the values around the range refused. */
const VOLUMES: readonly number[] = [3, 4, 9, 10];
const NOT_VOLUMES: readonly unknown[] = [0, 2, 11, 3.5, "4", null];

/** A stepped integer range: its ends and a middle value are allowed; off-step and out-of-range values are not. */
function stepped(min: number, max: number, step: number): readonly [unknown[], unknown[]] {
  return [
    [min, min + step, max],
    [min - step, min + 1, max + step, max - 1, String(min), null],
  ];
}

function expectStepped(
  section: Section,
  field: string,
  factory: number,
  range: readonly number[],
): void {
  const [min, max, step] = range;
  const [allowed, rejected] = stepped(min ?? 0, max ?? 0, step ?? 1);
  expectSetting({ section, field, factory, allowed, rejected });
}

const ENERGY_REJECTED: readonly unknown[] = [0, 1, 6, 11, 201, 205, 360, "200", null];

describe("setup profile, system and display", () => {
  it("C3-SET-010 language is a locale with a catalogue, en by default", () => {
    expectSetting({
      section: "system",
      field: "language",
      factory: "en",
      allowed: ["en", "cs", "uk"],
      rejected: ["de", "EN", "en-US", "ua", "", null],
    });
  });

  it("C3-SET-023 colours are default or inverted, inverted in the factory profile", () => {
    expectSetting({
      section: "display",
      field: "colours",
      factory: "inverted",
      allowed: ["default", "inverted"],
      rejected: ["night", "dark", "light", "", null],
    });
  });
});

describe("setup profile, ECG", () => {
  it("C3-SET-040 ECG speed is 12.5, 25 or 50 mm/s, 25 by default", () => {
    expectSetting({
      section: "ecg",
      field: "speedMmPerS",
      factory: 25,
      allowed: C3_CURVE_SPEEDS_MM_PER_S,
      rejected: [0, 10, 12, 26, 100, "25", null],
    });
  });

  it("C3-SET-041 ECG amplitude is auto or x0.25, x0.5, x1, x2, x1 by default", () => {
    expectSetting({
      section: "ecg",
      field: "amplitude",
      factory: 1,
      allowed: ["auto", ...C3_ECG_AMPLIFICATIONS],
      rejected: [0, 0.1, 3, 4, "x1", "Auto", null],
    });
  });

  it("C3-SET-042 QRS marker is on by default", () => {
    toggle("ecg", "qrsMarker", true);
  });

  it("C3-SET-043 ECG auto curve is off by default", () => {
    toggle("ecg", "autoCurve", false);
  });

  it("C3-SET-048 the 20 Hz filter is off by default", () => {
    toggle("ecg", "filter20Hz", false);
  });

  it("C3-SET-051 electrode code is code1 or code2, code1 by default", () => {
    expectSetting({
      section: "ecg",
      field: "electrodeCode",
      factory: "code1",
      allowed: ["code1", "code2"],
      rejected: ["code3", "RA", "", 1, null],
    });
  });
});

describe("setup profile, QRS and pulse tone", () => {
  it("C3-SET-044 the QRS/pulse tone is enabled by default", () => {
    toggle("qrsPulseTone", "enabled", true);
  });

  it("C3-SET-045 a dynamic tone is off by default", () => {
    toggle("qrsPulseTone", "dynamic", false);
  });

  it("C3-SET-046 the tone volume is 3 to 10, 4 by default", () => {
    expectSetting({
      section: "qrsPulseTone",
      field: "volume",
      factory: 4,
      allowed: VOLUMES,
      rejected: NOT_VOLUMES,
    });
  });

  it("C3-SET-047 the QRS tone is tone1 to tone4, tone2 by default", () => {
    expectSetting({
      section: "qrsPulseTone",
      field: "qrsTone",
      factory: "tone2",
      allowed: ["tone1", "tone2", "tone3", "tone4"],
      rejected: ["tone0", "tone5", "Tone 1", 1, null],
    });
  });

  it("C3-SET-057 the pulse tone is tone1 to tone4, tone4 by default", () => {
    expectSetting({
      section: "qrsPulseTone",
      field: "pulseTone",
      factory: "tone4",
      allowed: ["tone1", "tone2", "tone3", "tone4"],
      rejected: ["tone0", "tone5", "Tone 4", 4, null],
    });
  });
});

describe("setup profile, oximetry, CO2 and NIBP", () => {
  it("C3-SET-055 the pleth speed is 12.5, 25 or 50 mm/s, 25 by default", () => {
    expectSetting({
      section: "oximetry",
      field: "speedMmPerS",
      factory: 25,
      allowed: C3_CURVE_SPEEDS_MM_PER_S,
      rejected: [0, 6.25, 24, 100, "25", null],
    });
  });

  it("C3-SET-056 the pleth auto curve is on by default", () => {
    toggle("oximetry", "autoCurve", true);
  });

  it("C3-SET-060 the averaging is 2-4s to 16s, 8s by default", () => {
    expect(C3_OXIMETRY_AVERAGINGS).toEqual(["2-4s", "4-6s", "8s", "10s", "12s", "14s", "16s"]);
    expectSetting({
      section: "oximetry",
      field: "averaging",
      factory: "8s",
      allowed: C3_OXIMETRY_AVERAGINGS,
      rejected: ["6s", "18s", "8", 8, "", null],
    });
  });

  it("C3-SET-065 the CO2 speed is 3.13, 6.25, 12.5 or 25 mm/s, 6.25 by default", () => {
    expectSetting({
      section: "co2",
      field: "speedMmPerS",
      factory: 6.25,
      allowed: C3_CO2_SPEEDS_MM_PER_S,
      rejected: [0, 3, 6, 50, "6.25", null],
    });
  });

  it("C3-SET-066 the CO2 scale ends at 60, 80 or 100 mmHg, 60 by default", () => {
    expectSetting({
      section: "co2",
      field: "scaleMaxMmHg",
      factory: 60,
      allowed: C3_CO2_SCALES_MAX_MMHG,
      rejected: [0, 40, 70, 120, "60", null],
    });
  });

  it("C3-SET-067 the CO2 auto curve is on by default", () => {
    toggle("co2", "autoCurve", true);
  });

  it("C3-SET-068 the CO2 unit is mmHg or kPa, mmHg by default", () => {
    expectSetting({
      section: "co2",
      field: "unit",
      factory: "mmHg",
      allowed: ["mmHg", "kPa"],
      rejected: ["%", "volPercent", "MMHG", "", null],
    });
  });

  it("C3-SET-070 the NIBP interval is 1, 2, 3, 5, 10, 15, 30 or 60 minutes, 5 by default", () => {
    expectSetting({
      section: "nibp",
      field: "autoIntervalMin",
      factory: 5,
      allowed: C3_NIBP_INTERVALS_MIN,
      rejected: [...strangers(C3_NIBP_INTERVALS_MIN), 0, 4, 120, "off"],
    });
  });

  it("C3-SET-071 the automatic NIBP measurement is off by default", () => {
    toggle("nibp", "autoEnabled", false);
  });

  it("C3-SET-072 the initial NIBP patient is adult, child or neonate, adult by default", () => {
    expectSetting({
      section: "nibp",
      field: "initialPatient",
      factory: "adult",
      allowed: ["adult", "child", "neonate"],
      rejected: ["infant", "Adult", "", null],
    });
  });

  it("C3-SET-073 the adult initial pressure is 120 to 280 mmHg in steps of 10, 180 by default", () => {
    expectStepped("nibp", "initialPressureAdultMmHg", 180, [120, 280, 10]);
  });

  it("C3-SET-075 the child initial pressure is 80 to 170 mmHg in steps of 10, 120 by default", () => {
    expectStepped("nibp", "initialPressureChildMmHg", 120, [80, 170, 10]);
  });

  it("C3-SET-076 the neonate initial pressure is 60 to 140 mmHg in steps of 10, 90 by default", () => {
    expectStepped("nibp", "initialPressureNeonateMmHg", 90, [60, 140, 10]);
  });

  it("C3-SET-074 the R-wave gating indicator is on by default", () => {
    toggle("nibp", "rWaveGating", true);
  });
});

describe("setup profile, defibrillation", () => {
  it("C3-SET-080 the energy list is 2, 3, 4, 5, 10, then 15 to 200 J in steps of 5", () => {
    expect(C3_ENERGIES_J.slice(0, 6)).toEqual([2, 3, 4, 5, 10, 15]);
    expect(C3_ENERGIES_J.slice(5)).toEqual(
      Array.from({ length: 38 }, (_, index) => 15 + 5 * index),
    );
  });

  it("C3-SET-080 the first manual energy is off or from the energy list, 200 J by default", () => {
    expectSetting({
      section: "defib",
      field: "autoEnergyManualAdultJ",
      factory: 200,
      allowed: ["off", ...C3_ENERGIES_J],
      rejected: ENERGY_REJECTED,
    });
  });

  it("C3-SET-082 the analyse reminder is on by default", () => {
    toggle("defib", "reminderAnalyse", true);
  });

  it("C3-SET-083 the AED energy is from the energy list, 200 J by default", () => {
    expectSetting({
      section: "defib",
      field: "autoEnergyAedAdultJ",
      factory: 200,
      allowed: C3_ENERGIES_J,
      rejected: ["off", ...ENERGY_REJECTED],
    });
  });

  it("C3-SET-085 the AED energy is locked by default", () => {
    toggle("defib", "aedEnergyLocked", true);
  });

  it("C3-SET-086 the preShock CPR is none, 8, 10, 15 or 20 compressions, none by default", () => {
    expectSetting({
      section: "defib",
      field: "preShockCprCompressions",
      factory: "none",
      allowed: [8, 10, 15, 20],
      rejected: [0, 5, 9, 25, "8", "off", null],
    });
  });

  it("C3-SET-087 the preShock CPR metronome is off by default", () => {
    toggle("defib", "preShockCprMetronome", false);
  });

  it("C3-SET-088 the AED analysis autostart is off by default", () => {
    toggle("defib", "aedAnalysisAutostart", false);
  });

  it("C3-SET-089 the AED charging tone is off by default", () => {
    toggle("defib", "chargingToneAed", false);
  });

  it("C3-SET-096 the manual charging tone is off by default", () => {
    toggle("defib", "chargingToneManual", false);
  });
});

describe("setup profile, CPR metronome and voice", () => {
  it("C3-SET-100 the adult compression rate is 80 to 120 per minute in steps of 5, 100 by default", () => {
    expectStepped("metronome", "adultCompressionRatePerMin", 100, [80, 120, 5]);
  });

  it("C3-SET-101 the adult 30:2 ventilation pause is 3 to 6 s, 4 by default", () => {
    expectSetting({
      section: "metronome",
      field: "adultVentilation30to2S",
      factory: 4,
      allowed: [3, 5, 6],
      rejected: [2, 7, 4.5, "4", null],
    });
  });

  it("C3-SET-102 the child compression rate is 80 to 140 per minute in steps of 5, 100 by default", () => {
    expectStepped("metronome", "childCompressionRatePerMin", 100, [80, 140, 5]);
  });

  it("C3-SET-103 the child 15:2 ventilation pause is 3 to 8 s, 4 by default", () => {
    expectSetting({
      section: "metronome",
      field: "childVentilation15to2S",
      factory: 4,
      allowed: [3, 7, 8],
      rejected: [2, 9, 4.5, "4", null],
    });
  });

  it("C3-SET-112 the child 30:2 ventilation pause is 3 to 8 s, 4 by default", () => {
    expectSetting({
      section: "metronome",
      field: "childVentilation30to2S",
      factory: 4,
      allowed: [3, 7, 8],
      rejected: [2, 9, 4.5, "4", null],
    });
  });

  it("C3-SET-104 the CPR interval is 2 or 3 minutes, 2 by default", () => {
    expectSetting({
      section: "metronome",
      field: "cprIntervalMin",
      factory: 2,
      allowed: [2, 3],
      rejected: [0, 1, 4, "2", null],
    });
  });

  it("C3-SET-105 the CPR cycle pie chart is shown by default", () => {
    toggle("metronome", "cprCycleShown", true);
  });

  it("C3-SET-108 the compression tone volume is 3 to 10, 10 by default", () => {
    expectSetting({
      section: "metronome",
      field: "compressionToneVolume",
      factory: 10,
      allowed: VOLUMES,
      rejected: [...NOT_VOLUMES, "off"],
    });
  });

  it("C3-SET-109 the ventilation tone volume is off or 3 to 10, 10 by default", () => {
    expectSetting({
      section: "metronome",
      field: "ventilationToneVolume",
      factory: 10,
      allowed: ["off", ...VOLUMES],
      rejected: NOT_VOLUMES,
    });
  });

  it("C3-SET-110 the AED metronome autostart is off or one of five modes, off by default", () => {
    expectSetting({
      section: "metronome",
      field: "autostartAed",
      factory: "off",
      allowed: ["adult30to2", "adultContinuous", "child30to2", "child15to2", "childContinuous"],
      rejected: ["adult15to2", "adult", "continuous", "Off", false, null],
    });
  });

  it("C3-SET-113 the manual metronome autostart is off or one of five modes, off by default", () => {
    expectSetting({
      section: "metronome",
      field: "autostartManual",
      factory: "off",
      allowed: ["adult30to2", "adultContinuous", "child30to2", "child15to2", "childContinuous"],
      rejected: ["adult15to2", "adult", "continuous", "Off", false, null],
    });
  });

  it("C3-SET-106 the spoken AED messages are on by default", () => {
    toggle("voice", "aedPrompts", true);
  });

  it("C3-SET-107 the voice volume is off or 3 to 10, 10 by default", () => {
    expectSetting({
      section: "voice",
      field: "volume",
      factory: 10,
      allowed: ["off", ...VOLUMES],
      rejected: NOT_VOLUMES,
    });
  });
});

describe("setup profile, access", () => {
  it("C3-SET-120 the manual-mode code is not required by default", () => {
    toggle("access", "manualDefibCodeRequired", false);
  });

  it("C3-SET-122 the manual-mode code is four digits kept as text, 0000 by default", () => {
    expectSetting({
      section: "access",
      field: "manualDefibCode",
      factory: "0000",
      allowed: ["0123", "9999", "0007"],
      rejected: ["123", "12345", "12a4", "", 1234, null],
    });
  });
});

describe("setup profile, alarm limits", () => {
  it("C3-SET-136 HR limits are low 25 to 150 and high 70 to 250 in steps of 5, 50 and 120 by default", () => {
    expectSetting({
      section: "alarms",
      field: "hrLimitsPerMin",
      factory: { low: 50, high: 120 },
      allowed: [
        { low: 25, high: 250 },
        { low: 150, high: 155 },
        { low: "off", high: "off" },
        { low: 50, high: "off" },
      ],
      rejected: [
        { low: 20, high: 120 },
        { low: 155, high: 250 },
        { low: 51, high: 120 },
        { low: 50, high: 65 },
        { low: 50, high: 255 },
        { low: 120, high: 120 },
        { low: 125, high: 120 },
        { low: 50 },
      ],
    });
  });

  it("C3-SET-137 SpO2 limits are low 65 to 98 and high 90 to 99 in steps of 1, 90 and off by default", () => {
    expectSetting({
      section: "alarms",
      field: "spo2LimitsPercent",
      factory: { low: 90, high: "off" },
      allowed: [
        { low: 65, high: 99 },
        { low: 98, high: 99 },
        { low: "off", high: 90 },
      ],
      rejected: [
        { low: 64, high: 99 },
        { low: 99, high: 99 },
        { low: 90, high: 89 },
        { low: 90, high: 100 },
        { low: 95, high: 95 },
        { low: 90.5, high: 99 },
      ],
    });
  });

  it("C3-SET-138 PR limits are low 25 to 100 and high 70 to 235 in steps of 5, 50 and 120 by default", () => {
    expectSetting({
      section: "alarms",
      field: "prLimitsPerMin",
      factory: { low: 50, high: 120 },
      allowed: [
        { low: 25, high: 235 },
        { low: 100, high: 105 },
        { low: "off", high: "off" },
      ],
      rejected: [
        { low: 20, high: 120 },
        { low: 105, high: 235 },
        { low: 50, high: 65 },
        { low: 50, high: 240 },
        { low: 50, high: 122 },
        { low: 110, high: 100 },
      ],
    });
  });

  it("C3-SET-139 CO2 limits are low 10 to 80 and high 15 to 100 in steps of 1, 30 and 50 by default", () => {
    expectSetting({
      section: "alarms",
      field: "co2LimitsMmHg",
      factory: { low: 30, high: 50 },
      allowed: [
        { low: 10, high: 100 },
        { low: 80, high: 81 },
        { low: "off", high: "off" },
      ],
      rejected: [
        { low: 9, high: 50 },
        { low: 81, high: 100 },
        { low: 30, high: 14 },
        { low: 30, high: 101 },
        { low: 50, high: 50 },
        { low: 50, high: 40 },
      ],
    });
  });

  it("C3-SET-153 RR limits are low 5 to 40 and high 15 to 80 in steps of 1, 8 and 18 by default", () => {
    expectSetting({
      section: "alarms",
      field: "rrLimitsPerMin",
      factory: { low: 8, high: 18 },
      allowed: [
        { low: 5, high: 80 },
        { low: 40, high: 41 },
        { low: "off", high: "off" },
      ],
      rejected: [
        { low: 4, high: 18 },
        { low: 41, high: 80 },
        { low: 8, high: 14 },
        { low: 8, high: 81 },
        { low: 18, high: 18 },
      ],
    });
  });

  it("C3-SET-154 NIBP limits are systolic 50 to 150 and 100 to 250, diastolic 10 to 80 and 50 to 120, step 5", () => {
    const factory = { systolicLow: 80, systolicHigh: 200, diastolicLow: 40, diastolicHigh: 100 };
    expectSetting({
      section: "alarms",
      field: "nibpLimitsMmHg",
      factory,
      allowed: [
        { systolicLow: 50, systolicHigh: 250, diastolicLow: 10, diastolicHigh: 120 },
        { systolicLow: 150, systolicHigh: 155, diastolicLow: 80, diastolicHigh: 85 },
        { systolicLow: "off", systolicHigh: "off", diastolicLow: "off", diastolicHigh: "off" },
      ],
      rejected: [
        { ...factory, systolicLow: 45 },
        { ...factory, systolicLow: 155 },
        { ...factory, systolicHigh: 95 },
        { ...factory, systolicHigh: 255 },
        { ...factory, diastolicLow: 5 },
        { ...factory, diastolicLow: 85 },
        { ...factory, diastolicHigh: 45 },
        { ...factory, diastolicHigh: 125 },
        { ...factory, systolicLow: 82 },
        { ...factory, systolicLow: 150, systolicHigh: 150 },
        { ...factory, diastolicLow: 80, diastolicHigh: 75 },
        { systolicLow: 80, systolicHigh: 200, diastolicLow: 40 },
      ],
    });
  });
});

describe("setup profile, simulation", () => {
  const charged = (chargePercent: number): unknown => ({ kind: "charged", chargePercent });
  const BATTERY_REJECTED: readonly unknown[] = [
    charged(-1),
    charged(101),
    { kind: "charged" },
    { kind: "unrecognised" },
    { kind: "faulty" },
    { kind: "absent", chargePercent: 5 },
    "absent",
    50,
    null,
  ];

  it("C3-SET-140 battery slot 1 holds a charge of 0 to 100 percent or nothing, 100 by default", () => {
    expectSetting({
      section: "simulation",
      field: "battery1",
      factory: charged(100),
      allowed: [charged(0), charged(55.5), { kind: "absent" }],
      rejected: BATTERY_REJECTED,
    });
  });

  it("C3-SET-146 battery slot 2 holds a charge of 0 to 100 percent or nothing, 100 by default", () => {
    expectSetting({
      section: "simulation",
      field: "battery2",
      factory: charged(100),
      allowed: [charged(0), charged(55.5), { kind: "absent" }],
      rejected: BATTERY_REJECTED,
    });
  });

  it("C3-SET-147 battery slot 3 holds a charge of 0 to 100 percent or nothing, 100 by default", () => {
    expectSetting({
      section: "simulation",
      field: "battery3",
      factory: charged(100),
      allowed: [charged(0), charged(55.5), { kind: "absent" }],
      rejected: BATTERY_REJECTED,
    });
  });

  it("C3-SET-141 external power is off by default", () => {
    toggle("simulation", "mains", false);
  });

  it("C3-SET-142 the self-test result is pass or fail, pass by default", () => {
    expectSetting({
      section: "simulation",
      field: "selfTestResult",
      factory: "pass",
      allowed: ["pass", "fail"],
      rejected: ["passed", "Pass", "", null],
    });
  });

  it("C3-SET-145 the NIBP duration profile is realistic or demo, realistic by default", () => {
    expectSetting({
      section: "simulation",
      field: "nibpDurationProfile",
      factory: "realistic",
      allowed: ["realistic", "demo"],
      rejected: ["fast", "Demo", "", null],
    });
  });
});

/** The factory profile with the values the training profiles share (C3-SET-151, C3-SET-152). */
function trainingFrom(base: SetupProfile): SetupProfile {
  return {
    ...base,
    defib: { ...base.defib, chargingToneAed: true, chargingToneManual: true },
    metronome: { ...base.metronome, autostartAed: "adult30to2", autostartManual: "adult30to2" },
    simulation: {
      ...base.simulation,
      mains: true,
      nibpDurationProfile: "demo",
      startMode: "instant",
    },
    telemetry: {
      destinations: [
        { name: "Cardiac centre", kind: "server" },
        { name: "Dispatch", kind: "fax" },
      ],
      defaultDestination: "Cardiac centre",
    },
  };
}

describe("setup profile, telemetry destinations", () => {
  const destinations = (count: number): unknown[] =>
    Array.from({ length: count }, (_, i) => ({ name: `D${String(i)}`, kind: "fax" }));

  it("C3-SET-156 destinations are 0 to 50 entries, Site 1 of kind fax by default", () => {
    expect(factoryProfile.telemetry.destinations).toEqual([{ name: "Site 1", kind: "fax" }]);
    expect(accepts("telemetry", "destinations", [])).toBe(true);
    expect(accepts("telemetry", "destinations", destinations(50))).toBe(true);
    expect(accepts("telemetry", "destinations", destinations(51))).toBe(false);
    expect(accepts("telemetry", "destinations", "Site 1")).toBe(false);
    expect(accepts("telemetry", "destinations", null)).toBe(false);
  });

  it("C3-SET-157 an entry has a name of 1 to 14 characters and one of the four kinds, nothing else", () => {
    const entry = (name: unknown, kind: unknown): unknown[] => [{ name, kind }];
    for (const kind of ["fax", "server", "serverAuto", "email"]) {
      expect(accepts("telemetry", "destinations", entry("S", kind)), kind).toBe(true);
    }
    expect(accepts("telemetry", "destinations", entry("12345678901234", "fax"))).toBe(true);
    expect(accepts("telemetry", "destinations", entry("123456789012345", "fax"))).toBe(false);
    expect(accepts("telemetry", "destinations", entry("", "fax"))).toBe(false);
    expect(accepts("telemetry", "destinations", entry("S", "phone"))).toBe(false);
    expect(accepts("telemetry", "destinations", entry("S", null))).toBe(false);
    expect(accepts("telemetry", "destinations", [{ name: "S", kind: "fax", address: "x" }])).toBe(
      false,
    );
  });

  it("C3-SET-158 the default destination is null or one of the names; the factory default is null", () => {
    expect(factoryProfile.telemetry.defaultDestination).toBeNull();
    const profile = (name: unknown): unknown => ({
      ...factoryProfile,
      telemetry: { destinations: [{ name: "Site 1", kind: "fax" }], defaultDestination: name },
    });
    expect(SetupProfileSchema.safeParse(profile("Site 1")).success).toBe(true);
    expect(SetupProfileSchema.safeParse(profile(null)).success).toBe(true);
    expect(SetupProfileSchema.safeParse(profile("Other")).success).toBe(false);
    expect(SetupProfileSchema.safeParse(profile(1)).success).toBe(false);
  });

  it("C3-SET-158 the training profiles hold Cardiac centre (default) and Dispatch", () => {
    for (const profile of [aedTrainingProfile, alsTrainingProfile]) {
      expect(profile.telemetry.destinations.map((entry) => entry.name)).toEqual([
        "Cardiac centre",
        "Dispatch",
      ]);
      expect(profile.telemetry.defaultDestination).toBe("Cardiac centre");
    }
  });
});

describe("setup profile, schema and built-in profiles", () => {
  it("C3-SET-005 has exactly the groups of the factory-defaults tables and rejects unknown fields", () => {
    expect(Object.keys(factoryProfile)).toEqual([
      "system",
      "display",
      "ecg",
      "qrsPulseTone",
      "oximetry",
      "co2",
      "nibp",
      "defib",
      "metronome",
      "voice",
      "access",
      "alarms",
      "simulation",
      "telemetry",
    ]);
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, extra: 1 }).success).toBe(false);
    expect(
      SetupProfileSchema.safeParse({ ...factoryProfile, ecg: { ...factoryProfile.ecg, extra: 1 } })
        .success,
    ).toBe(false);
    for (const section of Object.keys(factoryProfile)) {
      const rest = Object.fromEntries(
        Object.entries(factoryProfile).filter(([key]) => key !== section),
      );
      expect(SetupProfileSchema.safeParse(rest).success, `${section} is required`).toBe(false);
    }
  });

  it("C3-SET-006 the settings that are not profile fields have no field", () => {
    const notFields = [
      ["system", "mainsFilterHz"],
      ["display", "brightness"],
      ["display", "dimMode"],
      ["display", "autoDimMin"],
      ["ecg", "monitoringLowPassHz"],
      ["defib", "autoEnergyManualChildJ"],
      ["defib", "autoEnergyAedChildJ"],
      ["metronome", "cprSensor"],
    ] as const;
    for (const [section, field] of notFields) {
      expect(accepts(section, field, 1), `${section}.${field}`).toBe(false);
    }
    expect(Object.keys(factoryProfile).includes("pacer")).toBe(false);
  });

  it("C3-SET-150 the factory profile has exactly the factory values", () => {
    expect(SetupProfileSchema.parse(factoryProfile)).toEqual(factoryProfile);
    expect(factoryProfile.display.colours).toBe("inverted");
    expect(factoryProfile.access.manualDefibCode).toBe("0000");
    expect(factoryProfile.nibp.initialPressureAdultMmHg).toBe(180);
    expect(factoryProfile.simulation).toEqual({
      battery1: { kind: "charged", chargePercent: 100 },
      battery2: { kind: "charged", chargePercent: 100 },
      battery3: { kind: "charged", chargePercent: 100 },
      mains: false,
      selfTestResult: "pass",
      nibpDurationProfile: "realistic",
      startMode: "realistic",
      qrsToneAtSwitchOn: "off",
    });
  });

  it("C3-SET-155 the start mode is instant or realistic, realistic by default", () => {
    expect(factoryProfile.simulation.startMode).toBe("realistic");
    for (const startMode of ["instant", "realistic"]) {
      const profile = {
        ...factoryProfile,
        simulation: { ...factoryProfile.simulation, startMode },
      };
      expect(SetupProfileSchema.safeParse(profile).success, startMode).toBe(true);
    }
    for (const startMode of ["Instant", "fast", "", true, 0, null, undefined]) {
      const profile = {
        ...factoryProfile,
        simulation: { ...factoryProfile.simulation, startMode },
      };
      expect(SetupProfileSchema.safeParse(profile).success, String(startMode)).toBe(false);
    }
  });

  it("C3-SET-159 the QRS/pulse tone at switch-on is off or a softkey step, off by default", () => {
    expect(factoryProfile.simulation.qrsToneAtSwitchOn).toBe("off");
    for (const step of ["off", "4", "6", "8", "10"]) {
      const profile = {
        ...factoryProfile,
        simulation: { ...factoryProfile.simulation, qrsToneAtSwitchOn: step },
      };
      expect(SetupProfileSchema.safeParse(profile).success, step).toBe(true);
    }
    for (const step of ["5", "3", "11", 4, "Off", "", null, undefined]) {
      const profile = {
        ...factoryProfile,
        simulation: { ...factoryProfile.simulation, qrsToneAtSwitchOn: step },
      };
      expect(SetupProfileSchema.safeParse(profile).success, String(step)).toBe(false);
    }
  });

  it("C3-SET-159 refuses a simulation group without the QRS/pulse tone step, and als-training starts at step 4", () => {
    const without = Object.fromEntries(
      Object.entries(factoryProfile.simulation).filter(([key]) => key !== "qrsToneAtSwitchOn"),
    );
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, simulation: without }).success).toBe(
      false,
    );
    expect(alsTrainingProfile.simulation.qrsToneAtSwitchOn).toBe("4");
    expect(aedTrainingProfile.simulation.qrsToneAtSwitchOn).toBe("off");
  });

  it("C3-SET-155 refuses a simulation group without the start mode", () => {
    const withoutStartMode = Object.fromEntries(
      Object.entries(factoryProfile.simulation).filter(([key]) => key !== "startMode"),
    );
    expect(
      SetupProfileSchema.safeParse({ ...factoryProfile, simulation: withoutStartMode }).success,
    ).toBe(false);
  });

  it("C3-SET-151 OQ-849 aed-training is the training profile with the manual-mode code required", () => {
    expect(SetupProfileSchema.parse(aedTrainingProfile)).toEqual(aedTrainingProfile);
    expect(aedTrainingProfile).toEqual({
      ...trainingFrom(factoryProfile),
      access: { manualDefibCodeRequired: true, manualDefibCode: "0000" },
    });
  });

  it("C3-SET-152 als-training is the training profile with the automatic NIBP interval enabled and no code", () => {
    expect(SetupProfileSchema.parse(alsTrainingProfile)).toEqual(alsTrainingProfile);
    expect(alsTrainingProfile).toEqual({
      ...trainingFrom(factoryProfile),
      nibp: { ...factoryProfile.nibp, autoEnabled: true },
      simulation: { ...trainingFrom(factoryProfile).simulation, qrsToneAtSwitchOn: "4" },
    });
    expect(alsTrainingProfile.access.manualDefibCodeRequired).toBe(false);
  });

  it.each([
    ["aed-training", aedTrainingProfile],
    ["als-training", alsTrainingProfile],
  ] as const)("OQ-850 %s holds the values of a training simulation", (_id, profile) => {
    expect(profile.simulation.startMode).toBe("instant");
    expect(profile.defib.chargingToneManual).toBe(true);
    expect(profile.defib.chargingToneAed).toBe(true);
    expect(profile.voice).toEqual({ aedPrompts: true, volume: 10 });
    expect(profile.metronome.autostartManual).toBe("adult30to2");
    expect(profile.metronome.autostartAed).toBe("adult30to2");
    expect(profile.metronome.compressionToneVolume).toBe(10);
    expect(profile.metronome.ventilationToneVolume).toBe(10);
    expect(profile.qrsPulseTone.enabled).toBe(true);
    expect(profile.qrsPulseTone.volume).toBe(4);
    expect(profile.simulation.nibpDurationProfile).toBe("demo");
    expect(profile.simulation.mains).toBe(true);
    for (const battery of [
      profile.simulation.battery1,
      profile.simulation.battery2,
      profile.simulation.battery3,
    ]) {
      expect(battery).toEqual({ kind: "charged", chargePercent: 100 });
    }
  });

  it("keeps the factory profile as it was except for the new start mode", () => {
    expect(factoryProfile.defib.chargingToneAed).toBe(false);
    expect(factoryProfile.defib.chargingToneManual).toBe(false);
    expect(factoryProfile.metronome.autostartManual).toBe("off");
    expect(factoryProfile.simulation.mains).toBe(false);
    expect(factoryProfile.simulation.nibpDurationProfile).toBe("realistic");
  });

  it("C3-SET-004 lists the built-in profiles factory, aed-training and als-training with dark colours", () => {
    expect(Object.keys(monitorC3SetupProfiles)).toEqual([
      "factory",
      "aed-training",
      "als-training",
    ]);
    for (const profile of Object.values(monitorC3SetupProfiles)) {
      expect(profile.display.colours).toBe("inverted");
    }
  });

  it("C3-SET-004 built-in profile ids are per model, the same id exists for both models", () => {
    const c3 = builtinSetupProfilesOf("monitor-c3").map((entry) => entry.id);
    const l15 = builtinSetupProfilesOf("monitor-l15").map((entry) => entry.id);
    expect(c3).toEqual(["factory", "aed-training", "als-training"]);
    expect(l15).toContain("factory");
    expect(findBuiltinSetupProfile("monitor-c3", FACTORY_SETUP_PROFILE_ID)?.profile).toBe(
      factoryProfile,
    );
  });

  it("C3-SET-005 steppedInt accepts only the values on the step", () => {
    const schema = steppedInt(10, 30, 10);
    expect([10, 20, 30].every((value) => schema.safeParse(value).success)).toBe(true);
    expect([0, 15, 40, 20.5].some((value) => schema.safeParse(value).success)).toBe(false);
  });
});
