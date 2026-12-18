import { describe, expect, it } from "vitest";

import { ALLOWED_DEVICE_ACTIONS } from "../../device-action.js";
import { BUILTIN_SETUP_PROFILES } from "../../setup-profile-registry.js";
import { ApplySetupProfilePayloadSchema } from "./device-commands.js";
import { MonitorD3StatusSchema } from "./device-status.js";
import { factoryProfile } from "./setup-factory.js";
import { SetupProfileSchema } from "./setup-profile.js";
import {
  SET_ROWS,
  accepts,
  acceptsPatched,
  choice,
  expectSetting,
  numberChoice,
  patched,
  range,
  stepped,
  toggle,
  valueAt,
} from "./setup-profile.test-support.js";
import {
  aedTrainingProfile,
  alsTrainingProfile,
  monitorD3SetupProfiles,
} from "./setup-profiles.js";
import { D3_ECG_LEADS, D3_LANGUAGES, D3_NIBP_INTERVALS_MIN } from "./setup-values.js";

const GROUPS = [
  "general",
  "display",
  "ecg",
  "spo2",
  "nibp",
  "co2",
  "alarms",
  "sounds",
  "manual",
  "aed",
  "pacer",
  "cpr",
  "simulation",
] as const;

/** A first and a last row number of the SET range a chapter owns. */
type RowRange = readonly [number, number];

/** The SET ranges of the chapters that own a group (03 "Groups and owners"). */
const OWNER_RANGES: ReadonlyMap<string, readonly RowRange[]> = new Map([
  ["general", [[1, 99]]],
  [
    "display",
    [
      [1, 99],
      [160, 163],
    ],
  ],
  ["ecg", [[100, 199]]],
  ["spo2", [[100, 199]]],
  ["nibp", [[100, 199]]],
  ["co2", [[100, 199]]],
  [
    "alarms",
    [
      [35, 35],
      [200, 299],
    ],
  ],
  ["sounds", [[300, 349]]],
  [
    "manual",
    [
      [30, 31],
      [450, 499],
    ],
  ],
  ["aed", [[400, 449]]],
  ["pacer", [[500, 549]]],
  ["cpr", [[450, 489]]],
  [
    "simulation",
    [
      [1, 99],
      [450, 489],
    ],
  ],
]);

function rowNumber(id: string): number {
  return Number(id.slice("D3-SET-".length));
}

function groupOf(path: string): string {
  return path.split(".")[0] ?? "";
}

/** The field names of every group of the schema, by group. */
function fieldsByGroup(): ReadonlyMap<string, readonly string[]> {
  return new Map(
    Object.entries(SetupProfileSchema.shape).map(([group, schema]) => [
      group,
      Object.keys(schema.shape),
    ]),
  );
}

describe("D3-SET-005 groups, order and strictness", () => {
  it("D3-SET-005 has the thirteen groups in the order of the chapter", () => {
    expect(Object.keys(SetupProfileSchema.shape)).toEqual(GROUPS);
  });

  it("D3-SET-005 accepts the three built-in profiles and rejects a missing group", () => {
    for (const profile of Object.values(monitorD3SetupProfiles)) {
      expect(SetupProfileSchema.safeParse(profile).success).toBe(true);
    }
    for (const group of GROUPS) {
      const without = Object.fromEntries(
        Object.entries(factoryProfile).filter(([name]) => name !== group),
      );
      expect(SetupProfileSchema.safeParse(without).success, group).toBe(false);
    }
  });

  it("D3-SET-005 rejects an unknown field at the top, in every group and inside a nested row", () => {
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, extra: 1 }).success).toBe(false);
    for (const group of GROUPS) {
      expect(accepts(`${group}.extra`, 1), group).toBe(false);
    }
    expect(accepts("simulation.battery1.extra", 1)).toBe(false);
    expect(accepts("alarms.hr.extra", 1)).toBe(false);
    expect(accepts("alarms.hr.adu.extra", 1)).toBe(false);
    expect(accepts("alarms.spo2Desat.extra", 1)).toBe(false);
  });

  it("D3-SET-005 rejects a missing field in a group", () => {
    const general = Object.fromEntries(
      Object.entries(factoryProfile.general).filter(([field]) => field !== "language"),
    );
    expect(SetupProfileSchema.safeParse({ ...factoryProfile, general }).success).toBe(false);
  });

  it("D3-SET-005 has 98 profile fields, 23 of them in the group alarms", () => {
    expect(SET_ROWS).toHaveLength(98);
    expect(new Set(SET_ROWS.map((entry) => entry.id)).size).toBe(98);
    expect(new Set(SET_ROWS.map((entry) => entry.path)).size).toBe(98);
    expect(SET_ROWS.filter((entry) => groupOf(entry.path) === "alarms")).toHaveLength(23);
  });
});

describe("D3-SET-006 ownership of the rows", () => {
  it("D3-SET-006 has exactly the fields of the configuration tables, in the group of their row", () => {
    const rowsByGroup = new Map<string, string[]>();
    for (const entry of SET_ROWS) {
      const group = groupOf(entry.path);
      rowsByGroup.set(group, [
        ...(rowsByGroup.get(group) ?? []),
        entry.path.slice(group.length + 1),
      ]);
    }
    for (const [group, fields] of fieldsByGroup()) {
      expect([...fields].sort(), group).toEqual([...(rowsByGroup.get(group) ?? [])].sort());
    }
  });

  it("D3-SET-006 puts every row in a SET range its group's chapter owns", () => {
    for (const entry of SET_ROWS) {
      const ranges = OWNER_RANGES.get(groupOf(entry.path)) ?? [];
      const number = rowNumber(entry.id);
      expect(
        ranges.some(([first, last]) => number >= first && number <= last),
        `${entry.id} ${entry.path}`,
      ).toBe(true);
    }
  });

  it("D3-SET-006 orders the fields of a group by the SET row IDs ascending", () => {
    const order = [
      ["alarms", "noBatteryStatusIndicator", "hr"],
      ["manual", "therapyAccess", "therapyPassword", "defaultEnergyAdu"],
      ["display", "highContrast", "brightness", "wave2ThreeLead"],
      ["simulation", "battery1", "mains", "therapyCable", "padImpedanceOhm"],
    ] as const;
    for (const [group, ...first] of order) {
      expect(fieldsByGroup().get(group)?.slice(0, first.length), group).toEqual(first);
    }
    expect(fieldsByGroup().get("manual")?.slice(-2)).toEqual(["syncAfterShock", "remoteSync"]);
  });
});

describe("D3-SET-001 to D3-SET-004 and D3-SET-007 structure of the profile on the wire", () => {
  it("D3-SET-001 the status names the pending profile and applySetupProfile carries a snapshot", () => {
    const status = {
      powered: true,
      setupProfileId: "factory",
      batteries: { slot1: 1 },
      mains: true,
    };
    expect(MonitorD3StatusSchema.safeParse(status).success).toBe(true);
    expect(
      MonitorD3StatusSchema.safeParse({ ...status, pendingSetupProfileId: "aed-training" }).success,
    ).toBe(true);
    const command = { profileId: "als-training", profile: alsTrainingProfile };
    expect(ApplySetupProfilePayloadSchema.parse(command)).toEqual(command);
    expect(ApplySetupProfilePayloadSchema.safeParse({ profileId: "als-training" }).success).toBe(
      false,
    );
  });

  it("D3-SET-002 has the simulation group with the four simulation fields", () => {
    expect(fieldsByGroup().get("simulation")).toEqual([
      "battery1",
      "mains",
      "therapyCable",
      "padImpedanceOhm",
    ]);
  });

  it("D3-SET-003 nothing on the wire writes the profile from the device", () => {
    expect(ALLOWED_DEVICE_ACTIONS["monitor-d3"].some((type) => /profile|setup/iu.test(type))).toBe(
      false,
    );
    expect(Object.keys(MonitorD3StatusSchema.shape).filter((key) => /profile/iu.test(key))).toEqual(
      ["setupProfileId", "pendingSetupProfileId"],
    );
  });

  it("D3-SET-004 has the three built-in profiles with kebab-case ids, per model", () => {
    expect(Object.keys(monitorD3SetupProfiles)).toEqual([
      "factory",
      "als-training",
      "aed-training",
    ]);
    expect(BUILTIN_SETUP_PROFILES["monitor-d3"].map((entry) => entry.id)).toEqual(
      Object.keys(monitorD3SetupProfiles),
    );
  });

  it("D3-SET-007 offers the three locales with a catalogue as the screen language", () => {
    expect(D3_LANGUAGES).toEqual(["en", "cs", "uk"]);
    for (const language of D3_LANGUAGES) {
      expect(accepts("general.language", language)).toBe(true);
    }
    expect(accepts("general.language", "de")).toBe(false);
  });
});

describe("D3-SET-008 the password rule", () => {
  it.each(["direct", "confirmed", "password"])(
    "D3-SET-008 accepts a four-digit password with the access %s",
    (therapyAccess) => {
      for (const therapyPassword of ["0000", "0123", "9999", "1000"]) {
        expect(
          acceptsPatched(
            { path: "manual.therapyAccess", value: therapyAccess },
            { path: "manual.therapyPassword", value: therapyPassword },
          ),
          `${therapyAccess} ${therapyPassword}`,
        ).toBe(true);
      }
    },
  );

  it.each(["direct", "confirmed", "password"])(
    "D3-SET-008 rejects a password that is not four digits with the access %s",
    (therapyAccess) => {
      for (const therapyPassword of [
        "",
        "000",
        "00000",
        "12a4",
        "12 4",
        " 123",
        "１２３４",
        1234,
        null,
      ]) {
        expect(
          acceptsPatched(
            { path: "manual.therapyAccess", value: therapyAccess },
            { path: "manual.therapyPassword", value: therapyPassword },
          ),
          `${therapyAccess} ${JSON.stringify(therapyPassword)}`,
        ).toBe(false);
      }
    },
  );

  it("D3-SET-008 requires the password field with the access password", () => {
    const manual = Object.fromEntries(
      Object.entries(factoryProfile.manual).filter(([field]) => field !== "therapyPassword"),
    );
    const withoutPassword = { ...factoryProfile, manual: { ...manual, therapyAccess: "password" } };
    expect(SetupProfileSchema.safeParse(withoutPassword).success).toBe(false);
  });
});

describe("D3-SET-009 settings that are not profile fields", () => {
  it.each([
    ["D3-SET-060 system time", "general.systemTime"],
    ["D3-SET-061 time format", "general.timeFormat"],
    ["D3-SET-062 device name", "general.deviceName"],
    ["D3-SET-062 institution", "general.institution"],
    ["D3-SET-063 wave line", "display.waveLine"],
    ["D3-SET-064 modules", "general.modules"],
    ["D3-SET-065 configuration password", "general.configPassword"],
    ["D3-SET-066 auto test time", "general.autoTestTime"],
    ["D3-SET-067 network setup", "general.networkSetup"],
    ["D3-SET-068 mark event setup", "general.markEventSetup"],
    ["D3-SET-069 voice language", "general.voiceLanguage"],
  ])("D3-SET-009 refuses the setting %s as a field", (_label, path) => {
    expect(accepts(path, "x")).toBe(false);
    expect(accepts(path, true)).toBe(false);
  });
});

describe("D3-SET-050 to D3-SET-052 built-in profiles", () => {
  it.each([
    "general",
    "display",
    "ecg",
    "spo2",
    "nibp",
    "co2",
    "alarms",
    "sounds",
    "manual",
    "aed",
    "pacer",
    "cpr",
    "simulation",
  ])("D3-SET-050 the factory profile equals the factory column of the group %s", (group) => {
    const rows = SET_ROWS.filter((entry) => groupOf(entry.path) === group);
    expect(rows.length).toBeGreaterThan(0);
    for (const entry of rows) {
      expect(valueAt(factoryProfile, entry.path), entry.id).toEqual(entry.factory);
    }
  });

  it("D3-SET-050 factory is the first built-in profile and parses", () => {
    expect(monitorD3SetupProfiles["factory"]).toBe(factoryProfile);
    expect(SetupProfileSchema.safeParse(factoryProfile).success).toBe(true);
  });

  it("D3-SET-051 als-training differs from factory in the name, mains, the auxiliary parameter and the impedance indicator only", () => {
    expect(valueAt(alsTrainingProfile, "general.profileName")).toBe("ALS Training");
    expect(valueAt(alsTrainingProfile, "simulation.mains")).toBe(true);
    expect(valueAt(alsTrainingProfile, "manual.monitorPara")).toBe("co2");
    expect(valueAt(alsTrainingProfile, "manual.impedanceIndicator")).toBe(true);
    const expected = patched(
      { path: "general.profileName", value: "ALS Training" },
      { path: "simulation.mains", value: true },
      { path: "manual.monitorPara", value: "co2" },
      { path: "manual.impedanceIndicator", value: true },
    );
    expect(alsTrainingProfile).toEqual(expected);
    expect(SetupProfileSchema.safeParse(alsTrainingProfile).success).toBe(true);
  });

  it("D3-SET-052 aed-training is als-training with the name AED Training and the access by password 0000", () => {
    const expected = patched(
      { path: "general.profileName", value: "AED Training" },
      { path: "simulation.mains", value: true },
      { path: "manual.monitorPara", value: "co2" },
      { path: "manual.impedanceIndicator", value: true },
      { path: "manual.therapyAccess", value: "password" },
      { path: "manual.therapyPassword", value: "0000" },
    );
    expect(aedTrainingProfile).toEqual(expected);
    expect(SetupProfileSchema.safeParse(aedTrainingProfile).success).toBe(true);
  });
});

describe("D3-SET-010 to D3-SET-013 general", () => {
  it("D3-SET-010 general.language is one of the locales with a catalogue, factory en", () => {
    choice("general.language", D3_LANGUAGES);
  });

  it("D3-SET-011 general.patientCategory is adult or pediatric, factory adult, no neonate", () => {
    choice("general.patientCategory", ["adult", "pediatric"]);
    expect(accepts("general.patientCategory", "neonate")).toBe(false);
    expect(accepts("general.patientCategory", "neo")).toBe(false);
  });

  it("D3-SET-012 general.profileName is 1 to 20 characters, factory Factory", () => {
    expectSetting(
      "general.profileName",
      ["A", "x".repeat(20), "ALS Training", "  "],
      ["", "x".repeat(21), 5, null, undefined],
    );
  });

  it("D3-SET-013 general.dateFormat is yyyy-mm-dd, mm-dd-yyyy or dd-mm-yyyy, factory yyyy-mm-dd", () => {
    choice("general.dateFormat", ["yyyy-mm-dd", "mm-dd-yyyy", "dd-mm-yyyy"]);
    expect(accepts("general.dateFormat", "yyyy/mm/dd")).toBe(false);
  });
});

describe("D3-SET-020 to D3-SET-021 and D3-SET-160 to D3-SET-163 display", () => {
  it("D3-SET-020 display.highContrast is a boolean, factory off", () => {
    toggle("display.highContrast");
  });

  it("D3-SET-021 display.brightness is 1 to 10, factory 8", () => {
    range("display.brightness", 1, 10);
  });

  it("D3-SET-160 display.wave2ThreeLead is pleth or co2, factory pleth", () => {
    choice("display.wave2ThreeLead", ["pleth", "co2"]);
    expect(accepts("display.wave2ThreeLead", "ecg2")).toBe(false);
  });

  it("D3-SET-161 display.wave3ThreeLead is pleth or co2, factory co2", () => {
    choice("display.wave3ThreeLead", ["pleth", "co2"]);
    expect(accepts("display.wave3ThreeLead", "ecg2")).toBe(false);
  });

  it("D3-SET-162 display.wave2FiveLead is ecg2, pleth or co2, factory ecg2", () => {
    choice("display.wave2FiveLead", ["ecg2", "pleth", "co2"]);
    expect(accepts("display.wave2FiveLead", "resp")).toBe(false);
  });

  it("D3-SET-163 display.wave3FiveLead is ecg2, pleth or co2, factory pleth", () => {
    choice("display.wave3FiveLead", ["ecg2", "pleth", "co2"]);
    expect(accepts("display.wave3FiveLead", "resp")).toBe(false);
  });
});

describe("D3-SET-100 to D3-SET-116 ECG", () => {
  const FIVE_LEAD = { path: "ecg.leadSet", value: "fiveLead" } as const;

  it("D3-SET-100 ecg.leadSet is threeLead or fiveLead, factory threeLead", () => {
    choice("ecg.leadSet", ["threeLead", "fiveLead"]);
    expect(accepts("ecg.leadSet", "3-Lead")).toBe(false);
  });

  it("D3-SET-101 ecg.ecg1Lead is I, II or III with threeLead and any of the seven leads with fiveLead, factory II", () => {
    expectSetting("ecg.ecg1Lead", ["I", "III"], ["", "V1", "avr", "AVR", 2, null, undefined]);
    for (const lead of D3_ECG_LEADS) {
      const threeLeadLead = ["I", "II", "III"].includes(lead);
      expect(acceptsPatched({ path: "ecg.ecg1Lead", value: lead }), `threeLead ${lead}`).toBe(
        threeLeadLead,
      );
      expect(
        acceptsPatched(
          FIVE_LEAD,
          { path: "ecg.ecg1Lead", value: lead },
          { path: "ecg.ecg2Lead", value: lead === "I" ? "II" : "I" },
        ),
        `fiveLead ${lead}`,
      ).toBe(true);
    }
    expect(D3_ECG_LEADS).toHaveLength(7);
  });

  it("D3-SET-102 ecg.ecg2Lead is any of the seven leads but the ecg1Lead, with either lead set, factory V", () => {
    expectSetting("ecg.ecg2Lead", ["I", "III", "aVR", "aVL", "aVF"], ["", "V1", "II", 5, null]);
    for (const lead of D3_ECG_LEADS) {
      expect(acceptsPatched({ path: "ecg.ecg2Lead", value: lead }), `threeLead ${lead}`).toBe(
        lead !== "II",
      );
      expect(
        acceptsPatched(
          FIVE_LEAD,
          { path: "ecg.ecg1Lead", value: "V" },
          { path: "ecg.ecg2Lead", value: lead },
        ),
        `fiveLead ${lead}`,
      ).toBe(lead !== "V");
    }
  });

  it("D3-SET-102 the factory V is valid with threeLead because ECG2 exists only with fiveLead", () => {
    expect(valueAt(factoryProfile, "ecg.leadSet")).toBe("threeLead");
    expect(valueAt(factoryProfile, "ecg.ecg2Lead")).toBe("V");
    expect(SetupProfileSchema.safeParse(factoryProfile).success).toBe(true);
  });

  it("D3-SET-103 ecg.gain is x0.25, x0.5, x1, x2, x4 or auto, factory x1", () => {
    choice("ecg.gain", ["x0.25", "x0.5", "x1", "x2", "x4", "auto"]);
    expect(accepts("ecg.gain", "x8")).toBe(false);
    expect(accepts("ecg.gain", 1)).toBe(false);
  });

  it("D3-SET-104 ecg.sweepMmPerS is 6.25, 12.5, 25 or 50, factory 25", () => {
    numberChoice("ecg.sweepMmPerS", [6.25, 12.5, 25, 50], [0, 5, 6, 24, 100]);
  });

  it("D3-SET-105 ecg.bandwidth is monitor or therapy, factory therapy", () => {
    choice("ecg.bandwidth", ["monitor", "therapy"]);
    expect(accepts("ecg.bandwidth", "diagnostic")).toBe(false);
  });

  it("D3-SET-106 ecg.notchHz is 50 or 60, factory 50", () => {
    numberChoice("ecg.notchHz", [50, 60], [0, 49, 55, 61, 100]);
  });

  it("D3-SET-107 ecg.qrsVolume is 0 to 10, factory 2", () => {
    range("ecg.qrsVolume", 0, 10);
  });

  it("D3-SET-108 ecg.paced is a boolean, factory off", () => {
    toggle("ecg.paced");
  });

  it("D3-SET-109 ecg.arrhythmia is a boolean, factory off", () => {
    toggle("ecg.arrhythmia");
  });

  it("D3-SET-110 ecg.asystoleDelayS is 3 to 10 seconds, factory 5", () => {
    range("ecg.asystoleDelayS", 3, 10);
  });

  it("D3-SET-111 ecg.vtachRateBpm is 100 to 200 in steps of 5, factory 130", () => {
    stepped("ecg.vtachRateBpm", 100, 200, 5);
  });

  it("D3-SET-112 ecg.vbrdRateBpm is 15 to 60 in steps of 5, factory 40", () => {
    stepped("ecg.vbrdRateBpm", 15, 60, 5);
  });

  it("D3-SET-113 ecg.extremeTachyAduBpm is 60 to 300 in steps of 5, factory 160", () => {
    stepped("ecg.extremeTachyAduBpm", 60, 300, 5);
  });

  it("D3-SET-114 ecg.extremeTachyPedBpm is 60 to 300 in steps of 5, factory 180", () => {
    stepped("ecg.extremeTachyPedBpm", 60, 300, 5);
  });

  it("D3-SET-115 ecg.extremeBradyAduBpm is 15 to 120 in steps of 5, factory 35", () => {
    stepped("ecg.extremeBradyAduBpm", 15, 120, 5);
  });

  it("D3-SET-116 ecg.extremeBradyPedBpm is 15 to 120 in steps of 5, factory 50", () => {
    stepped("ecg.extremeBradyPedBpm", 15, 120, 5);
  });
});

describe("D3-SET-130 to D3-SET-155 SpO2, NIBP and CO2", () => {
  it("D3-SET-130 spo2.sweepMmPerS is 12.5 or 25, factory 25", () => {
    numberChoice("spo2.sweepMmPerS", [12.5, 25], [0, 6.25, 50, 24]);
  });

  it("D3-SET-131 spo2.sensitivity is high, med or low, factory med", () => {
    choice("spo2.sensitivity", ["high", "med", "low"]);
    expect(accepts("spo2.sensitivity", "medium")).toBe(false);
  });

  it("D3-SET-132 spo2.nibpSimul is a boolean, factory off", () => {
    toggle("spo2.nibpSimul");
  });

  it("D3-SET-140 nibp.interval is manual or one of the 15 intervals in minutes, factory manual", () => {
    expectSetting(
      "nibp.interval",
      ["manual", ...D3_NIBP_INTERVALS_MIN],
      [0, 4, 481, 2.4, 6, 45, "5", "Manual", "off", null, undefined],
    );
    expect(D3_NIBP_INTERVALS_MIN).toEqual([
      1, 2, 2.5, 3, 5, 10, 15, 20, 30, 60, 90, 120, 180, 240, 480,
    ]);
  });

  it("D3-SET-150 co2.unit is mmHg or kPa, factory mmHg, no percent", () => {
    choice("co2.unit", ["mmHg", "kPa"]);
    expect(accepts("co2.unit", "%")).toBe(false);
  });

  it("D3-SET-151 co2.sweepMmPerS is 6.25, 12.5 or 25, factory 6.25", () => {
    numberChoice("co2.sweepMmPerS", [6.25, 12.5, 25], [0, 3.13, 50, 6]);
  });

  it("D3-SET-152 co2.scaleMmHg is 15, 20, 25, 40, 50, 60 or 80, factory 50", () => {
    numberChoice("co2.scaleMmHg", [15, 20, 25, 40, 50, 60, 80], [0, 10, 30, 100, 49]);
  });

  it("D3-SET-153 co2.scaleKpa is 2, 2.5, 3.5, 5, 7, 8 or 10, factory 7", () => {
    numberChoice("co2.scaleKpa", [2, 2.5, 3.5, 5, 7, 8, 10], [0, 1, 2.4, 4, 12]);
  });

  it("D3-SET-152 D3-SET-153 the scale in mmHg and the scale in kPa are independent", () => {
    expect(
      acceptsPatched(
        { path: "co2.unit", value: "kPa" },
        { path: "co2.scaleMmHg", value: 15 },
        { path: "co2.scaleKpa", value: 10 },
      ),
    ).toBe(true);
    expect(
      acceptsPatched(
        { path: "co2.unit", value: "mmHg" },
        { path: "co2.scaleMmHg", value: 80 },
        { path: "co2.scaleKpa", value: 2 },
      ),
    ).toBe(true);
  });

  it("D3-SET-154 co2.apneaTimeS is 10 to 40 seconds in steps of 5, factory 20", () => {
    numberChoice("co2.apneaTimeS", [10, 15, 20, 25, 30, 35, 40], [0, 5, 12, 45, 41]);
  });

  it("D3-SET-155 co2.waveType is draw or fill, factory draw", () => {
    choice("co2.waveType", ["draw", "fill"]);
  });
});

describe("D3-SET-300 sounds and D3-SET-040 to D3-SET-042, D3-SET-460 simulation", () => {
  it("D3-SET-300 sounds.keyVolume is 0 to 10, factory 2", () => {
    range("sounds.keyVolume", 0, 10);
  });

  it("D3-SET-040 simulation.battery1 is charged with 0 to 100 percent or absent, factory charged 100", () => {
    expectSetting(
      "simulation.battery1",
      [
        { kind: "charged", chargePercent: 0 },
        { kind: "charged", chargePercent: 55.5 },
        { kind: "absent" },
      ],
      [
        { kind: "charged", chargePercent: -1 },
        { kind: "charged", chargePercent: 101 },
        { kind: "charged" },
        { kind: "absent", chargePercent: 5 },
        { kind: "faulty" },
        { kind: "unrecognised" },
        "absent",
        50,
        null,
      ],
    );
  });

  it("D3-SET-041 simulation.mains is a boolean, factory off", () => {
    toggle("simulation.mains");
  });

  it("D3-SET-042 simulation.therapyCable is a boolean, factory on", () => {
    toggle("simulation.therapyCable");
  });

  it("D3-SET-460 simulation.padImpedanceOhm is 25 to 400 ohms, factory 80", () => {
    range("simulation.padImpedanceOhm", 25, 400);
  });
});
