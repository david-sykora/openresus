import { describe, expect, it } from "vitest";
import { z } from "zod";

import { SetupProfileSchema, factoryProfile } from "./setup-profile.js";
import {
  aedTrainingProfile,
  aedPasscodeProfile,
  alsTrainingProfile,
  monitorL15SetupProfiles,
} from "./setup-profiles.js";
import {
  AED_PROTOCOL_ENERGIES_J,
  CPR_TIMES_S,
  INITIAL_CPR_TIMES_S,
  LINE_FILTERS_HZ,
  MENU_TIMEOUTS_S,
  NIBP_INITIAL_PRESSURES_MMHG,
  NIBP_INTERVALS_MIN,
  PADS_DEFAULT_ENERGIES_J,
  SELECTABLE_ENERGIES_J,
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
  const group = groupOf(section);
  return Object.entries(group).find(([key]) => key === field)?.[1];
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
  return [...strange, String(values[0]), null, 0];
}

describe("setup profile, general", () => {
  it("L15-SET-011 menu timeout is 5, 10 or 30 seconds, 30 by default", () => {
    expectSetting({
      section: "general",
      field: "menuTimeoutS",
      factory: 30,
      allowed: MENU_TIMEOUTS_S,
      rejected: [...strangers(MENU_TIMEOUTS_S), 15, 60],
    });
  });

  it("L15-SET-012 line filter is 50 or 60 Hz, 60 by default", () => {
    expectSetting({
      section: "general",
      field: "lineFilterHz",
      factory: 60,
      allowed: LINE_FILTERS_HZ,
      rejected: [0, 49, 55, 61, "60"],
    });
  });

  it("L15-SET-013 clock mode is realTime or elapsed, realTime by default", () => {
    expectSetting({
      section: "general",
      field: "clockMode",
      factory: "realTime",
      allowed: ["realTime", "elapsed"],
      rejected: ["real", "RealTime", "", null],
    });
  });

  it("L15-SET-014 language is a locale with a catalogue, en by default", () => {
    expectSetting({
      section: "general",
      field: "language",
      factory: "en",
      allowed: ["en", "cs", "uk"],
      rejected: ["de", "EN", "en-US", "ua", "", null],
    });
  });

  it("L15-SET-015 site number is empty by default and has up to 14 characters", () => {
    expectSetting({
      section: "general",
      field: "siteNumber",
      factory: "",
      allowed: ["", "A", "12345678901234"],
      rejected: ["123456789012345", 5, null],
    });
  });

  it("L15-SET-016 OQ-211 device ID is the neutral SIM-0000 by default, up to 14 characters", () => {
    expect(factoryProfile.general.deviceId).toBe("SIM-0000");
    expectSetting({
      section: "general",
      field: "deviceId",
      factory: factoryProfile.general.deviceId,
      allowed: ["", "12345678901234"],
      rejected: ["123456789012345", 15, null],
    });
  });

  it("L15-SET-017 auto log is on by default", () => {
    toggle("general", "autoLog", true);
  });

  it("L15-SET-018 trend summary in Event Summary is off by default", () => {
    toggle("general", "trendSummaryInEventSummary", false);
  });
});

describe("setup profile, manual", () => {
  it("L15-SET-020 sync after shock is off by default", () => {
    toggle("manual", "syncAfterShock", false);
  });

  it("L15-SET-021 pads default energy is 200 J and omits 20 and 30 J", () => {
    expect(PADS_DEFAULT_ENERGIES_J).toEqual(
      SELECTABLE_ENERGIES_J.filter((energy) => energy !== 20 && energy !== 30),
    );
    expectSetting({
      section: "manual",
      field: "padsDefaultEnergyJ",
      factory: 200,
      allowed: PADS_DEFAULT_ENERGIES_J,
      rejected: [20, 30, 1, 11, 361, 400, "200", null],
    });
  });

  it("L15-SET-022 energy protocol is inactive by default or a list of energy levels", () => {
    expectSetting({
      section: "manual",
      field: "energyProtocolJ",
      factory: null,
      allowed: [[200], [20, 30, 50, 360], SELECTABLE_ENERGIES_J],
      rejected: [[], [1], [200, 11], [200, "300"], 200, "inactive"],
    });
    expect(
      accepts(
        "manual",
        "energyProtocolJ",
        Array.from({ length: 999 }, () => 200),
      ),
    ).toBe(true);
    expect(
      accepts(
        "manual",
        "energyProtocolJ",
        Array.from({ length: 1000 }, () => 200),
      ),
    ).toBe(false);
  });

  it("L15-SET-023 voice prompts are on by default", () => {
    toggle("manual", "voicePrompts", true);
  });

  it("L15-SET-024 shock tone is on by default", () => {
    toggle("manual", "shockTone", true);
  });

  it("L15-SET-025 manual access has seven values, manualDirect by default", () => {
    expectSetting({
      section: "manual",
      field: "manualAccess",
      factory: "manualDirect",
      allowed: [
        "manualDirect",
        "aedDirect",
        "aedConfirmOnce",
        "aedConfirmAlways",
        "aedPasscodeOnce",
        "aedPasscodeAlways",
        "aedRestricted",
      ],
      rejected: ["manual", "aedconfirmonce", "", null, 1],
    });
  });

  it("L15-SET-026 internal paddles default energy is 10 J, any selectable energy", () => {
    expectSetting({
      section: "manual",
      field: "internalPaddlesDefaultEnergyJ",
      factory: 10,
      allowed: SELECTABLE_ENERGIES_J,
      rejected: [1, 11, 361, "10", null],
    });
  });
});

describe("setup profile, AED", () => {
  it("L15-SET-030 passcode is 4 digits, 0000 by default", () => {
    expectSetting({
      section: "aed",
      field: "passcode",
      factory: "0000",
      allowed: ["0000", "1234", "9999"],
      rejected: ["000", "00000", "12a4", "", 1234, null, " 123"],
    });
  });

  it("L15-SET-031 energy protocol is an ascending list of 3 levels within 150 to 360 J", () => {
    expectSetting({
      section: "aed",
      field: "energyProtocolJ",
      factory: [200, 300, 360],
      allowed: [
        [150, 150, 150],
        [150, 175, 200],
        [360, 360, 360],
        [200, 200, 300],
      ],
      rejected: [
        [360, 300, 200],
        [200, 175, 360],
        [125, 200, 300],
        [200, 300, 361],
        [200, 300],
        [200, 300, 360, 360],
        [200, 300, "360"],
        [],
        null,
      ],
    });
    for (const level of AED_PROTOCOL_ENERGIES_J) {
      expect(accepts("aed", "energyProtocolJ", [level, level, level])).toBe(true);
    }
  });

  it("L15-SET-032 auto analyze is off or afterFirstShock, off by default", () => {
    expectSetting({
      section: "aed",
      field: "autoAnalyze",
      factory: "off",
      allowed: ["off", "afterFirstShock"],
      rejected: ["on", "afterfirstshock", true, null],
    });
  });

  it("L15-SET-033 motion detection is on by default", () => {
    toggle("aed", "motionDetection", true);
  });

  it("L15-SET-034 pulse check has four values, never by default", () => {
    expectSetting({
      section: "aed",
      field: "pulseCheck",
      factory: "never",
      allowed: ["always", "afterSecondNsa", "afterEveryNsa", "never"],
      rejected: ["sometimes", "Never", "", false, null],
    });
  });

  it("L15-SET-035 stacked shocks are off by default", () => {
    toggle("aed", "stackedShocks", false);
  });

  it("L15-SET-036 CPR time 1 is 15 s to 180 s or 30 min, 120 s by default", () => {
    expect(CPR_TIMES_S).toEqual([15, 30, 45, 60, 90, 120, 180, 1800]);
    expectSetting({
      section: "aed",
      field: "cprTimeAfterShockS",
      factory: 120,
      allowed: CPR_TIMES_S,
      rejected: [...strangers(CPR_TIMES_S), 1799, 1801, 3600, "120"],
    });
  });

  it("L15-SET-037 CPR time 2 is 15 s to 180 s or 30 min, 120 s by default", () => {
    expectSetting({
      section: "aed",
      field: "cprTimeAfterNoShockS",
      factory: 120,
      allowed: CPR_TIMES_S,
      rejected: [...strangers(CPR_TIMES_S), 1799, 1801, 3600, "120"],
    });
  });

  it("L15-SET-038 initial CPR is off, analyzeFirst or cprFirst, off by default", () => {
    expectSetting({
      section: "aed",
      field: "initialCpr",
      factory: "off",
      allowed: ["off", "analyzeFirst", "cprFirst"],
      rejected: ["on", "cpr", "", true, null],
    });
  });

  it("L15-SET-039 initial CPR time is 15 s to 180 s, 120 s by default, without 30 min", () => {
    expectSetting({
      section: "aed",
      field: "initialCprTimeS",
      factory: 120,
      allowed: INITIAL_CPR_TIMES_S,
      rejected: [...strangers(INITIAL_CPR_TIMES_S), 1800, "120"],
    });
  });

  it("L15-SET-040 pre-shock CPR is off, 15 s or 30 s, off by default", () => {
    expectSetting({
      section: "aed",
      field: "preShockCprS",
      factory: "off",
      allowed: ["off", 15, 30],
      rejected: [0, 10, 20, 45, "15", "on", null],
    });
  });
});

describe("setup profile, metronome", () => {
  it("L15-SET-050 metronome is on by default", () => {
    toggle("metronome", "metronome", true);
  });

  /** A compression:ventilation ratio field with its factory value. */
  function expectRatio(field: string, factory: string): void {
    expectSetting({
      section: "metronome",
      field,
      factory,
      allowed: ["30:2", "15:2", "10:1", "5:1", "99:99"],
      rejected: ["30", "30:", ":2", "30-2", "100:1", "30:2:1", "a:b", "", 30, null],
    });
  }

  it("L15-SET-051 adult no airway ratio is 30:2 by default", () => {
    expectRatio("adultNoAirwayRatio", "30:2");
  });

  it("L15-SET-052 adult airway ratio is 10:1 by default", () => {
    expectRatio("adultAirwayRatio", "10:1");
  });

  it("L15-SET-053 youth no airway ratio is 15:2 by default", () => {
    expectRatio("youthNoAirwayRatio", "15:2");
  });

  it("L15-SET-054 youth airway ratio is 10:1 by default", () => {
    expectRatio("youthAirwayRatio", "10:1");
  });
});

describe("setup profile, pacing", () => {
  it("L15-SET-060 pacing rate is 40 to 170 PPM, 60 by default", () => {
    expectSetting({
      section: "pacing",
      field: "ratePpm",
      factory: 60,
      allowed: [40, 41, 100, 169, 170],
      rejected: [39, 171, 0, -1, 60.5, "60", null],
    });
  });

  it("L15-SET-061 pacing current is 0 to 200 mA, 0 by default", () => {
    expectSetting({
      section: "pacing",
      field: "currentMa",
      factory: 0,
      allowed: [0, 1, 100, 199, 200],
      rejected: [-1, 201, 10.5, "0", null],
    });
  });

  it("L15-SET-062 pacing mode is demand or nonDemand, demand by default", () => {
    expectSetting({
      section: "pacing",
      field: "mode",
      factory: "demand",
      allowed: ["demand", "nonDemand"],
      rejected: ["fixed", "non-demand", "Demand", "", null],
    });
  });

  it("L15-SET-063 internal pacer detection is off by default", () => {
    toggle("pacing", "internalPacerDetection", false);
  });
});

describe("setup profile, monitoring", () => {
  const LEADS = ["I", "II", "III", "aVR", "aVL", "aVF", "V1", "V2", "V3", "V4", "V5", "V6"];
  const SOURCES = ["none", "spo2", "co2", "p1", "p2", "trend"];

  it("L15-SET-070 channel 1 default is paddles or an ECG lead, lead II by default", () => {
    expectSetting({
      section: "monitoring",
      field: "channel1Default",
      factory: "II",
      allowed: ["paddles", ...LEADS],
      rejected: ["none", "spo2", "cascade", "V7", "ii", "AVR", "", null],
    });
  });

  it("L15-SET-071 channel 2 is none, a lead, cascade, SpO2, CO2, P1, P2 or a trend, none by default", () => {
    expectSetting({
      section: "monitoring",
      field: "channel2",
      factory: "none",
      allowed: [...SOURCES, ...LEADS, "cascade"],
      rejected: ["paddles", "SpO2", "V7", "", null],
    });
  });

  it("L15-SET-072 channel 3 is none, a lead, SpO2, CO2, P1, P2 or a trend, none by default", () => {
    expectSetting({
      section: "monitoring",
      field: "channel3",
      factory: "none",
      allowed: [...SOURCES, ...LEADS],
      rejected: ["cascade", "paddles", "V7", "", null],
    });
  });

  it("L15-SET-073 SpO2 tone is off by default", () => {
    toggle("monitoring", "spo2Tone", false);
  });

  it("L15-SET-074 CO2 units are mmHg, kPa or volPercent, mmHg by default", () => {
    expectSetting({
      section: "monitoring",
      field: "co2Units",
      factory: "mmHg",
      allowed: ["mmHg", "kPa", "volPercent"],
      rejected: ["mmhg", "Vol %", "percent", "", null],
    });
  });

  it("L15-SET-075 NIBP initial pressure is 80 to 180 mmHg, 160 by default", () => {
    expectSetting({
      section: "monitoring",
      field: "nibpInitialPressureMmHg",
      factory: 160,
      allowed: NIBP_INITIAL_PRESSURES_MMHG,
      rejected: [...strangers(NIBP_INITIAL_PRESSURES_MMHG), 200, "160"],
    });
  });

  it("L15-SET-076 NIBP interval is off or 2 to 60 minutes, off by default", () => {
    expectSetting({
      section: "monitoring",
      field: "nibpIntervalMin",
      factory: "off",
      allowed: ["off", ...NIBP_INTERVALS_MIN],
      rejected: [...strangers(NIBP_INTERVALS_MIN), 120, "5", "Off", null],
    });
  });

  it("L15-SET-077 temperature units are celsius or fahrenheit, celsius by default", () => {
    expectSetting({
      section: "monitoring",
      field: "temperatureUnit",
      factory: "celsius",
      allowed: ["celsius", "fahrenheit"],
      rejected: ["kelvin", "C", "Celsius", "", null],
    });
  });

  it("L15-SET-078 trends are on by default", () => {
    toggle("monitoring", "trends", true);
  });

  it("L15-SET-079 CO2 BTPS correction is off by default", () => {
    toggle("co2", "btpsCorrection", false);
  });
});

describe("setup profile, 12-lead", () => {
  it("L15-SET-080 12-lead auto transmit is off by default", () => {
    toggle("twelveLead", "autoTransmit", false);
  });

  it("L15-SET-081 12-lead interpretation is on by default", () => {
    toggle("twelveLead", "interpretation", true);
  });

  it("L15-SET-082 12-lead format is 3 or 4 channels, standard or cabrera, 3-channel standard by default", () => {
    expectSetting({
      section: "twelveLead",
      field: "format",
      factory: { channelCount: 3, arrangement: "standard" },
      allowed: [
        { channelCount: 3, arrangement: "cabrera" },
        { channelCount: 4, arrangement: "standard" },
        { channelCount: 4, arrangement: "cabrera" },
      ],
      rejected: [
        { channelCount: 2, arrangement: "standard" },
        { channelCount: 5, arrangement: "standard" },
        { channelCount: 3, arrangement: "Standard" },
        { channelCount: 3 },
        { arrangement: "standard" },
        { channelCount: 3, arrangement: "standard", extra: true },
        "3-channel standard",
        null,
      ],
    });
  });

  it("L15-SET-083 12-lead auto print is on by default", () => {
    toggle("twelveLead", "autoPrint", true);
  });
});

describe("setup profile, events and alarms", () => {
  const keys = factoryProfile.events.eventKeys;

  it("L15-SET-090 event list has 22 distinct events, the first one generic", () => {
    expect(keys).toHaveLength(22);
    expect(keys[0]).toBe("generic");
    expect(new Set(keys).size).toBe(22);
    const accepted = (value: unknown): boolean => accepts("events", "eventKeys", value);
    expect(accepted([...keys].reverse())).toBe(false);
    expect(accepted(keys.slice(0, 21))).toBe(false);
    expect(accepted([...keys, "extra"])).toBe(false);
    expect(accepted([keys[0], ...keys.slice(2), keys[2]])).toBe(false);
    expect(accepted([...keys.slice(0, 21), "1bad"])).toBe(false);
    expect(accepted([keys[0], ...keys.slice(1, 21), "another"])).toBe(true);
    expect(accepted([...keys.slice(0, 21), 5])).toBe(false);
  });

  it("L15-SET-100 alarm volume is 1 to 10, 5 by default", () => {
    expectSetting({
      section: "alarms",
      field: "alarmVolume",
      factory: 5,
      allowed: [1, 2, 9, 10],
      rejected: [0, 11, -1, 5.5, "5", null],
    });
  });

  it("L15-SET-101 alarms at power on are off by default", () => {
    toggle("alarms", "alarmsAtPowerOn", false);
  });

  it("L15-SET-102 VF/VT alarm at power on is off by default", () => {
    toggle("alarms", "vfVtAlarmAtPowerOn", false);
  });
});

describe("setup profile, event summary and printer", () => {
  it("L15-SET-110 Event Summary format is short, medium or long, long by default", () => {
    expectSetting({
      section: "eventSummary",
      field: "format",
      factory: "long",
      allowed: ["short", "medium", "long"],
      rejected: ["full", "Long", "", null],
    });
  });

  it("L15-SET-111 auto print on defibrillation is on by default", () => {
    toggle("printer", "autoPrintOnDefibrillation", true);
  });

  it("L15-SET-112 auto print on the six other triggers is off by default", () => {
    const fields = [
      "autoPrintOnPacing",
      "autoPrintOnCheckPatient",
      "autoPrintOnShockAdvisory",
      "autoPrintOnPatientAlarms",
      "autoPrintOnEvents",
      "autoPrintOnInitialRhythm",
    ];
    for (const field of fields) {
      toggle("printer", field, false);
    }
  });

  it("L15-SET-113 printer ECG mode is monitor or diagnostic, monitor by default", () => {
    expectSetting({
      section: "printer",
      field: "ecgMode",
      factory: "monitor",
      allowed: ["monitor", "diagnostic"],
      rejected: ["Monitor", "extended", "", null],
    });
  });

  it("L15-SET-114 alarm, event and vitals waveforms in Event Summary are on, on, off by default", () => {
    toggle("printer", "alarmWaveformsInEventSummary", true);
    toggle("printer", "eventWaveformsInEventSummary", true);
    toggle("printer", "vitalsWaveformsInEventSummary", false);
  });
});

describe("setup profile, transmission", () => {
  it("L15-SET-120 default report is the 12-lead or the Event Summary, 12-lead by default", () => {
    expectSetting({
      section: "transmission",
      field: "defaultReport",
      factory: "twelveLead",
      allowed: ["twelveLead", "eventSummary"],
      rejected: ["vitalSigns", "snapshot", "continuous", "12-lead", "", null],
    });
  });

  it("L15-SET-121 sites are up to 72 names of 1 to 14 characters, Site 1 by default", () => {
    const sites = (count: number): string[] =>
      Array.from({ length: count }, (_, i) => `S${String(i)}`);
    expectSetting({
      section: "transmission",
      field: "sites",
      factory: ["Site 1"],
      allowed: [[], sites(72), ["12345678901234"], ["a", "b"]],
      rejected: [sites(73), ["123456789012345"], [""], [5], "Site 1", null],
    });
  });

  it("L15-SET-122 default site is none or one of the sites, none by default", () => {
    const withSites = (defaultSite: unknown): unknown => ({
      ...factoryProfile,
      transmission: { ...factoryProfile.transmission, defaultSite },
    });
    const valid = (defaultSite: unknown): boolean =>
      SetupProfileSchema.safeParse(withSites(defaultSite)).success;
    expect(factoryProfile.transmission.defaultSite).toBeNull();
    expect(valid(null)).toBe(true);
    expect(valid("Site 1")).toBe(true);
    expect(valid("Site 2")).toBe(false);
    expect(valid("site 1")).toBe(false);
    expect(valid("")).toBe(false);
    expect(valid(1)).toBe(false);
    expect(valid(undefined)).toBe(false);
  });

  it("L15-SET-123 wireless is on by default", () => {
    toggle("transmission", "wireless", true);
  });
});

describe("setup profile, simulation", () => {
  const battery = (kind: string, chargePercent?: number): unknown =>
    chargePercent === undefined ? { kind } : { kind, chargePercent };

  it("L15-SET-130 batteries 1 and 2 are charged 0 to 100 %, unrecognised, faulty or absent, 100 and 100 by default", () => {
    for (const field of ["battery1", "battery2"]) {
      expectSetting({
        section: "simulation",
        field,
        factory: { kind: "charged", chargePercent: 100 },
        allowed: [
          battery("charged", 0),
          battery("charged", 1),
          battery("charged", 99),
          battery("charged", 50.5),
          battery("unrecognised"),
          battery("faulty"),
          battery("absent"),
        ],
        rejected: [
          battery("charged", -1),
          battery("charged", 101),
          battery("charged"),
          battery("flat"),
          battery("absent", 50),
          100,
          null,
        ],
      });
    }
  });

  it("L15-SET-131 auxiliary power is off by default", () => {
    toggle("simulation", "auxiliaryPower", false);
  });

  it("L15-SET-132 self-test result is pass or fail, pass by default", () => {
    expectSetting({
      section: "simulation",
      field: "selfTestResult",
      factory: "pass",
      allowed: ["pass", "fail"],
      rejected: ["passed", "Pass", "", true, null],
    });
  });
});

/** What the training profiles differ in from the factory profile; the rest of both profiles is equal. */
const TRAINING_SITES = ["Cardiac centre", "Dispatch"];

function trainingFrom(base: SetupProfile): SetupProfile {
  return {
    ...base,
    manual: { ...base.manual, shockTone: true, voicePrompts: true },
    metronome: { ...base.metronome, metronome: true, adultNoAirwayRatio: "30:2" },
    alarms: { ...base.alarms, alarmVolume: 5 },
    transmission: { ...base.transmission, sites: TRAINING_SITES, defaultSite: "Cardiac centre" },
    simulation: {
      ...base.simulation,
      battery1: { kind: "charged", chargePercent: 100 },
      battery2: { kind: "charged", chargePercent: 100 },
      startMode: "instant",
    },
  };
}

describe("setup profile, start mode", () => {
  it("L15-SET-211 the start mode is instant or realistic, realistic by default", () => {
    expectSetting({
      section: "simulation",
      field: "startMode",
      factory: "realistic",
      allowed: ["instant", "realistic"],
      rejected: ["Instant", "fast", "", true, 0, null, undefined],
    });
  });

  it("L15-SET-212 the QRS volume at power-on is 0 to 10, 0 by default", () => {
    expectSetting({
      section: "simulation",
      field: "qrsVolumeAtPowerOn",
      factory: 0,
      allowed: [1, 5, 10],
      rejected: [-1, 11, 5.5, "5", true, null, undefined],
    });
  });

  it("L15-SET-212 refuses a simulation group without the QRS volume, and als-training starts at 5", () => {
    const without = Object.fromEntries(
      Object.entries(factoryProfile.simulation).filter(([key]) => key !== "qrsVolumeAtPowerOn"),
    );
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, simulation: without }).success).toBe(
      false,
    );
    expect(alsTrainingProfile.simulation.qrsVolumeAtPowerOn).toBe(5);
    expect(aedTrainingProfile.simulation.qrsVolumeAtPowerOn).toBe(0);
  });

  it("L15-SET-211 refuses a simulation group without the start mode", () => {
    const withoutStartMode = Object.fromEntries(
      Object.entries(factoryProfile.simulation).filter(([key]) => key !== "startMode"),
    );
    expect(
      SetupProfileSchema.safeParse({ ...factoryProfile, simulation: withoutStartMode }).success,
    ).toBe(false);
  });
});

describe("setup profile, additional profiles", () => {
  it("L15-SET-200 OQ-377 aed-training is the training profile with aedConfirmOnce, channel 1 on paddles and no SpO2 tone", () => {
    const expected: SetupProfile = {
      ...trainingFrom(factoryProfile),
      manual: {
        ...trainingFrom(factoryProfile).manual,
        manualAccess: "aedConfirmOnce",
      },
      monitoring: { ...factoryProfile.monitoring, channel1Default: "paddles", spo2Tone: false },
    };
    expect(aedTrainingProfile).toEqual(expected);
    expect(SetupProfileSchema.safeParse(aedTrainingProfile).success).toBe(true);
    expect(aedTrainingProfile.manual.manualAccess).toBe("aedConfirmOnce");
    expect(aedTrainingProfile.monitoring.channel1Default).toBe("paddles");
  });

  it("L15-SET-200 aed-training holds the training values", () => {
    expect(aedTrainingProfile.simulation.startMode).toBe("instant");
    expect(aedTrainingProfile.manual.shockTone).toBe(true);
    expect(aedTrainingProfile.manual.voicePrompts).toBe(true);
    expect(aedTrainingProfile.metronome.metronome).toBe(true);
    expect(aedTrainingProfile.metronome.adultNoAirwayRatio).toBe("30:2");
    expect(aedTrainingProfile.monitoring.spo2Tone).toBe(false);
    expect(aedTrainingProfile.alarms.alarmVolume).toBe(5);
    expect(aedTrainingProfile.transmission.sites).toEqual(["Cardiac centre", "Dispatch"]);
    expect(aedTrainingProfile.transmission.defaultSite).toBe("Cardiac centre");
    expect(aedTrainingProfile.simulation.battery1).toEqual({ kind: "charged", chargePercent: 100 });
    expect(aedTrainingProfile.simulation.battery2).toEqual({ kind: "charged", chargePercent: 100 });
  });

  it("OQ-318 aed-passcode is the aed-training profile with manual access aedPasscodeAlways and an instant start", () => {
    const expected: SetupProfile = {
      ...aedTrainingProfile,
      manual: { ...aedTrainingProfile.manual, manualAccess: "aedPasscodeAlways" },
    };
    expect(aedPasscodeProfile).toEqual(expected);
    expect(SetupProfileSchema.safeParse(aedPasscodeProfile).success).toBe(true);
    expect(aedPasscodeProfile.monitoring.channel1Default).toBe("paddles");
    expect(aedPasscodeProfile.aed.passcode).toBe("0000");
    expect(aedPasscodeProfile.simulation.startMode).toBe("instant");
  });

  it("L15-SET-201 als-training is the training profile with manualDirect, SpO2 and CO2 channels, alarms on and the SpO2 tone on", () => {
    const expected: SetupProfile = {
      ...trainingFrom(factoryProfile),
      monitoring: {
        ...factoryProfile.monitoring,
        channel2: "spo2",
        channel3: "co2",
        spo2Tone: true,
      },
      alarms: { ...factoryProfile.alarms, alarmVolume: 5, alarmsAtPowerOn: true },
      simulation: { ...trainingFrom(factoryProfile).simulation, qrsVolumeAtPowerOn: 5 },
    };
    expect(alsTrainingProfile).toEqual(expected);
    expect(SetupProfileSchema.safeParse(alsTrainingProfile).success).toBe(true);
    expect(alsTrainingProfile.alarms.alarmsAtPowerOn).toBe(true);
    expect(alsTrainingProfile.manual.manualAccess).toBe("manualDirect");
  });

  it("L15-SET-201 als-training holds the training values", () => {
    expect(alsTrainingProfile.simulation.startMode).toBe("instant");
    expect(alsTrainingProfile.manual.manualAccess).toBe("manualDirect");
    expect(alsTrainingProfile.manual.shockTone).toBe(true);
    expect(alsTrainingProfile.manual.voicePrompts).toBe(true);
    expect(alsTrainingProfile.metronome.metronome).toBe(true);
    expect(alsTrainingProfile.metronome.adultNoAirwayRatio).toBe("30:2");
    expect(alsTrainingProfile.monitoring.spo2Tone).toBe(true);
    expect(alsTrainingProfile.alarms.alarmVolume).toBe(5);
    expect(alsTrainingProfile.transmission.sites).toEqual(["Cardiac centre", "Dispatch"]);
    expect(alsTrainingProfile.transmission.defaultSite).toBe("Cardiac centre");
    expect(alsTrainingProfile.simulation.battery1).toEqual({ kind: "charged", chargePercent: 100 });
    expect(alsTrainingProfile.simulation.battery2).toEqual({ kind: "charged", chargePercent: 100 });
  });

  it("L15-SET-211 the factory profile starts realistic and has one site and no default site", () => {
    expect(factoryProfile.simulation.startMode).toBe("realistic");
    expect(factoryProfile.monitoring.spo2Tone).toBe(false);
    expect(factoryProfile.transmission.sites).toEqual(["Site 1"]);
    expect(factoryProfile.transmission.defaultSite).toBeNull();
  });

  it("L15-SET-200 L15-SET-201 derives the additional profiles without changing the factory profile", () => {
    expect(factoryProfile.manual.manualAccess).toBe("manualDirect");
    expect(factoryProfile.monitoring.channel1Default).toBe("II");
    expect(factoryProfile.monitoring.channel2).toBe("none");
    expect(factoryProfile.alarms.alarmsAtPowerOn).toBe(false);
    expect(Object.keys(monitorL15SetupProfiles)).toEqual([
      "factory",
      "aed-training",
      "aed-passcode",
      "als-training",
    ]);
  });
});

describe("setup profile schema", () => {
  it("SE-01 rejects unknown fields, missing groups and a non-object profile", () => {
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, extra: 1 }).success).toBe(false);
    expect(accepts("general", "unknownSetting", 1)).toBe(false);
    const withoutCo2 = Object.fromEntries(
      Object.entries(factoryProfile).filter(([group]) => group !== "co2"),
    );
    expect(SetupProfileSchema.safeParse(withoutCo2).success).toBe(false);
    expect(SetupProfileSchema.safeParse(null).success).toBe(false);
    expect(SetupProfileSchema.safeParse({}).success).toBe(false);
  });

  it("SE-01 round-trips the factory profile through JSON", () => {
    const parsed = SetupProfileSchema.parse(JSON.parse(JSON.stringify(factoryProfile)));
    expect(parsed).toEqual(factoryProfile);
  });
});
