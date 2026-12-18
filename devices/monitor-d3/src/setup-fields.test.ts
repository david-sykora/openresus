import { describe, expect, it } from "vitest";

import { schemaAt, schemaChoiceValues, schemaLeafPaths } from "@openresus/device-sdk";
import type { SetupFieldControl } from "@openresus/device-sdk";
import {
  MONITOR_D3_SETUP_PROFILES,
  MonitorD3SetupProfileSchema,
  monitorD3FactoryProfile,
} from "@openresus/protocol";
import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { catalogueNode, catalogueText } from "./catalogue.test-support.js";
import { monitorD3 } from "./definition.js";
import { setupGroupLabelKey, setupOptionLabelKey } from "./setup-choice-labels.js";
import { monitorD3SetupFields } from "./setup-fields.js";

const SPEC_FILES = import.meta.glob<string>(
  [
    "../../../docs/devices/monitor-d3/03-power-and-setup.md",
    "../../../docs/devices/monitor-d3/04-monitoring.md",
    "../../../docs/devices/monitor-d3/05-alarms.md",
    "../../../docs/devices/monitor-d3/06-aed.md",
    "../../../docs/devices/monitor-d3/07-manual-therapy.md",
    "../../../docs/devices/monitor-d3/08-sync.md",
    "../../../docs/devices/monitor-d3/09-pacing.md",
    "../../../docs/devices/monitor-d3/12-messages-and-sounds.md",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** One row of the configuration tables of the specification: a requirement and its schema field. */
interface SpecRow {
  readonly id: string;
  readonly field: string;
}

/** The leaves of the profile schema that belong to a schema field of the specification. */
function leavesOf(field: string): readonly string[] {
  return schemaLeafPaths(MonitorD3SetupProfileSchema).filter(
    (path) => path === field || path.startsWith(`${field}.`),
  );
}

/**
 * The profile-field rows of the configuration tables: the first cell is the requirement and the
 * second the schema field in backticks. A row whose field names no leaf (the built-in profile names
 * of D3-SET-050) is not a profile field.
 */
function specRows(): readonly SpecRow[] {
  return Object.values(SPEC_FILES)
    .flatMap((text) => text.split("\n"))
    .flatMap((line) => {
      const cells = line.split("|").map((cell) => cell.trim());
      const id = cells[1] ?? "";
      const field = /^`([A-Za-z0-9.]+)`$/u.exec(cells[2] ?? "")?.[1];
      return /^D3-SET-\d{3}$/u.test(id) && field !== undefined && leavesOf(field).length > 0
        ? [{ id, field }]
        : [];
    });
}

const SPEC_ROWS = specRows();

/** The profile-field requirements of the configuration tables, in the group order of D3-SET-005 and the row order of the schema. */
const PROFILE_FIELD_IDS = [
  "D3-SET-010",
  "D3-SET-011",
  "D3-SET-012",
  "D3-SET-013",
  "D3-SET-020",
  "D3-SET-021",
  "D3-SET-160",
  "D3-SET-161",
  "D3-SET-162",
  "D3-SET-163",
  "D3-SET-100",
  "D3-SET-101",
  "D3-SET-102",
  "D3-SET-103",
  "D3-SET-104",
  "D3-SET-105",
  "D3-SET-106",
  "D3-SET-107",
  "D3-SET-108",
  "D3-SET-109",
  "D3-SET-110",
  "D3-SET-111",
  "D3-SET-112",
  "D3-SET-113",
  "D3-SET-114",
  "D3-SET-115",
  "D3-SET-116",
  "D3-SET-130",
  "D3-SET-131",
  "D3-SET-132",
  "D3-SET-140",
  "D3-SET-150",
  "D3-SET-151",
  "D3-SET-152",
  "D3-SET-153",
  "D3-SET-154",
  "D3-SET-155",
  "D3-SET-035",
  "D3-SET-200",
  "D3-SET-201",
  "D3-SET-202",
  "D3-SET-203",
  "D3-SET-204",
  "D3-SET-205",
  "D3-SET-206",
  "D3-SET-207",
  "D3-SET-208",
  "D3-SET-209",
  "D3-SET-211",
  "D3-SET-212",
  "D3-SET-213",
  "D3-SET-214",
  "D3-SET-215",
  "D3-SET-216",
  "D3-SET-217",
  "D3-SET-218",
  "D3-SET-219",
  "D3-SET-220",
  "D3-SET-221",
  "D3-SET-222",
  "D3-SET-300",
  "D3-SET-030",
  "D3-SET-031",
  "D3-SET-450",
  "D3-SET-451",
  "D3-SET-452",
  "D3-SET-453",
  "D3-SET-454",
  "D3-SET-455",
  "D3-SET-456",
  "D3-SET-490",
  "D3-SET-491",
  "D3-SET-400",
  "D3-SET-401",
  "D3-SET-402",
  "D3-SET-403",
  "D3-SET-404",
  "D3-SET-405",
  "D3-SET-406",
  "D3-SET-407",
  "D3-SET-408",
  "D3-SET-409",
  "D3-SET-410",
  "D3-SET-411",
  "D3-SET-412",
  "D3-SET-413",
  "D3-SET-500",
  "D3-SET-501",
  "D3-SET-502",
  "D3-SET-503",
  "D3-SET-504",
  "D3-SET-457",
  "D3-SET-458",
  "D3-SET-459",
  "D3-SET-040",
  "D3-SET-041",
  "D3-SET-042",
  "D3-SET-460",
];

/** The groups in the order of D3-SET-005. */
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
];

/** The alarm limit rows with the requirement of each and the levels the row offers (D3-SET-200 to D3-SET-209). */
const LIMIT_ROWS: readonly (readonly [string, string, number, readonly string[]])[] = [
  ["hr", "D3-SET-200", 6, ["high", "medium"]],
  ["pr", "D3-SET-201", 6, ["high", "medium", "low"]],
  ["spo2", "D3-SET-202", 6, ["high", "medium"]],
  ["nibpSys", "D3-SET-204", 6, ["high", "medium"]],
  ["nibpMean", "D3-SET-205", 6, ["high", "medium"]],
  ["nibpDia", "D3-SET-206", 6, ["high", "medium"]],
  ["etco2", "D3-SET-207", 6, ["high", "medium"]],
  ["fico2", "D3-SET-208", 4, ["high", "medium"]],
  ["awrr", "D3-SET-209", 6, ["high", "medium"]],
];

/** The locales of the catalogues (MD-28). */
const LOCALES = ["en", "cs", "uk"] as const;

/** The control of a sample of leaves as the specification and the schema ask for it. */
const EXPECTED_CONTROL = new Map<string, SetupFieldControl>([
  ["general.language", "segmented"],
  ["general.patientCategory", "segmented"],
  ["general.profileName", "text"],
  ["general.dateFormat", "segmented"],
  ["display.highContrast", "toggle"],
  ["display.brightness", "number"],
  ["display.wave2ThreeLead", "segmented"],
  ["display.wave2FiveLead", "segmented"],
  ["ecg.leadSet", "segmented"],
  ["ecg.ecg1Lead", "select"],
  ["ecg.gain", "select"],
  ["ecg.sweepMmPerS", "segmented"],
  ["ecg.notchHz", "segmented"],
  ["ecg.qrsVolume", "number"],
  ["ecg.paced", "toggle"],
  ["ecg.vtachRateBpm", "number"],
  ["spo2.sweepMmPerS", "segmented"],
  ["spo2.sensitivity", "segmented"],
  ["nibp.interval", "select"],
  ["co2.unit", "segmented"],
  ["co2.scaleMmHg", "select"],
  ["co2.apneaTimeS", "select"],
  ["alarms.hr.enabled", "toggle"],
  ["alarms.hr.level", "segmented"],
  ["alarms.pr.level", "segmented"],
  ["alarms.hr.adu.high", "number"],
  ["alarms.fico2.ped.high", "number"],
  ["alarms.spo2Desat.adu", "number"],
  ["alarms.pauseTime", "select"],
  ["alarms.audioOff", "segmented"],
  ["alarms.volume", "number"],
  ["alarms.reminderVolume", "segmented"],
  ["alarms.toneIntervalLowS", "number"],
  ["sounds.keyVolume", "number"],
  ["manual.therapyAccess", "segmented"],
  ["manual.therapyPassword", "pin"],
  ["manual.defaultEnergyAdu", "select"],
  ["manual.monitorPara", "segmented"],
  ["manual.maxEnergy", "segmented"],
  ["aed.shockSeries", "segmented"],
  ["aed.energyAdu2", "select"],
  ["aed.voicePromptIntervalS", "select"],
  ["pacer.rate", "number"],
  ["pacer.outputStep", "segmented"],
  ["pacer.defaultMode", "segmented"],
  ["cpr.modeAdu", "segmented"],
  ["simulation.battery1", "battery"],
  ["simulation.mains", "toggle"],
  ["simulation.padImpedanceOhm", "number"],
]);

/** The number of closed choice values of the schema that the settings form labels: every value of every field with a closed list. */
const LABELLED_CHOICES = 294;

/** A segmented control shows at most this many choices; longer lists use a select. */
const SEGMENTED_LIMIT = 4;

function comparePaths(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function descriptorOf(path: string): (typeof monitorD3SetupFields)[number] | undefined {
  return monitorD3SetupFields.find((field) => field.path === path);
}

/** The text of a catalogue key in each locale; an empty string for a missing key. */
function textsOf(key: string): readonly string[] {
  return LOCALES.map((locale) => catalogueText(locale, key) ?? "");
}

/** The factory profile with the therapy access changed. */
function withAccess(
  access: MonitorD3SetupProfile["manual"]["therapyAccess"],
): MonitorD3SetupProfile {
  return {
    ...monitorD3FactoryProfile,
    manual: { ...monitorD3FactoryProfile.manual, therapyAccess: access },
  };
}

describe("MonitorD3 setup field descriptors", () => {
  it("D3-SET-005 has one descriptor per leaf of the setup profile schema and no extras", () => {
    const described = monitorD3SetupFields.map((field) => field.path);
    expect([...described].sort(comparePaths)).toEqual([
      ...schemaLeafPaths(MonitorD3SetupProfileSchema),
    ]);
    expect(new Set(described).size).toBe(described.length);
    expect(described).toHaveLength(142);
    expect(monitorD3.setupFields.map((field) => field.path)).toEqual(described);
  });

  it("D3-SET-005 reads the profile-field rows from the configuration tables of the specification", () => {
    expect(SPEC_ROWS.map((row) => row.id).sort()).toEqual([...PROFILE_FIELD_IDS].sort());
    expect(new Set(PROFILE_FIELD_IDS).size).toBe(98);
  });

  it("D3-SET-005 lists the groups in the order of the specification and every leaf in the order of the schema", () => {
    const groups = [...new Set(monitorD3SetupFields.map((field) => field.group))];
    expect(groups).toEqual(GROUPS);
    const ids = [...new Set(monitorD3SetupFields.map((field) => field.requirementId))];
    expect(ids).toEqual(PROFILE_FIELD_IDS);
    for (const field of monitorD3SetupFields) {
      expect(field.group, field.path).toBe(field.path.split(".")[0]);
    }
  });

  it.each(SPEC_ROWS)(
    "$id has the descriptors of $field with this requirement, grouped as in the specification",
    ({ id, field }) => {
      const leaves = leavesOf(field);
      expect(leaves.length, field).toBeGreaterThan(0);
      for (const path of leaves) {
        const descriptor = descriptorOf(path);
        expect(descriptor?.requirementId, path).toBe(id);
        expect(descriptor?.group, path).toBe(field.split(".")[0]);
      }
    },
  );

  it.each(SPEC_ROWS)("$id has a label in English, Czech and Ukrainian for $field", ({ field }) => {
    for (const path of leavesOf(field)) {
      const descriptor = descriptorOf(path);
      expect(descriptor, path).toBeDefined();
      const [english = "", czech = "", ukrainian = ""] = textsOf(descriptor?.labelKey ?? "");
      expect(english.length, path).toBeGreaterThan(0);
      expect(czech, path).not.toBe(english);
      expect(ukrainian, path).not.toBe(english);
      expect(czech.length, path).toBeGreaterThan(0);
      expect(ukrainian.length, path).toBeGreaterThan(0);
    }
  });

  it("D3-SET-200 describes a limit row as several leaves with one requirement", () => {
    for (const [row, id, count, levels] of LIMIT_ROWS) {
      const leaves = monitorD3SetupFields.filter((field) =>
        field.path.startsWith(`alarms.${row}.`),
      );
      expect(leaves, row).toHaveLength(count);
      for (const leaf of leaves) {
        expect(leaf.requirementId, leaf.path).toBe(id);
      }
      expect(descriptorOf(`alarms.${row}.enabled`)?.control).toBe("toggle");
      expect(descriptorOf(`alarms.${row}.level`)?.control).toBe("segmented");
      expect(schemaChoiceValues(MonitorD3SetupProfileSchema, `alarms.${row}.level`)).toEqual(
        levels,
      );
      expect(descriptorOf(`alarms.${row}.adu.high`)?.control).toBe("number");
      expect(descriptorOf(`alarms.${row}.ped.high`)?.control).toBe("number");
    }
    expect(descriptorOf("alarms.fico2.adu.low")).toBeUndefined();
    expect(descriptorOf("alarms.fico2.ped.low")).toBeUndefined();
    expect(descriptorOf("alarms.spo2Desat.adu")?.requirementId).toBe("D3-SET-203");
    expect(descriptorOf("alarms.spo2Desat.ped")?.requirementId).toBe("D3-SET-203");
  });

  it("D3-SET-001 applies a change at the next power-on", () => {
    for (const field of monitorD3SetupFields.filter(
      (candidate) => candidate.group !== "simulation",
    )) {
      expect(field.applies, field.path).toBe("nextPowerOn");
    }
    expect(descriptorOf("general.language")?.applies).toBe("nextPowerOn");
    expect(descriptorOf("alarms.hr.adu.low")?.applies).toBe("nextPowerOn");
    expect(descriptorOf("manual.therapyPassword")?.applies).toBe("nextPowerOn");
  });

  it("D3-SET-002 applies the fields of the simulation group at once", () => {
    const immediate = monitorD3SetupFields
      .filter((field) => field.applies === "immediately")
      .map((field) => field.path);
    expect(immediate).toEqual([
      "simulation.battery1",
      "simulation.mains",
      "simulation.therapyCable",
      "simulation.padImpedanceOhm",
    ]);
    expect(descriptorOf("simulation.mains")).toMatchObject({
      control: "toggle",
      requirementId: "D3-SET-041",
    });
    expect(descriptorOf("simulation.battery1")).toMatchObject({
      control: "battery",
      requirementId: "D3-SET-040",
    });
  });

  it("D3-SET-456 shows the maximum energy disabled, the one value 360 J, and every other field enabled but the password", () => {
    const maximum = descriptorOf("manual.maxEnergy");
    expect(maximum?.enabledWhen?.(monitorD3FactoryProfile)).toBe(false);
    expect(schemaChoiceValues(MonitorD3SetupProfileSchema, "manual.maxEnergy")).toEqual([360]);
    const others = monitorD3SetupFields.filter(
      (field) => field.path !== "manual.maxEnergy" && field.path !== "manual.therapyPassword",
    );
    expect(others.every((field) => field.enabledWhen === undefined)).toBe(true);
  });

  it("D3-SET-031 enables the password only while the therapy access is password", () => {
    const password = descriptorOf("manual.therapyPassword");
    expect(password?.enabledWhen?.(withAccess("direct"))).toBe(false);
    expect(password?.enabledWhen?.(withAccess("confirmed"))).toBe(false);
    expect(password?.enabledWhen?.(withAccess("password"))).toBe(true);
    expect(
      password?.enabledWhen?.(MONITOR_D3_SETUP_PROFILES["aed-training"] ?? withAccess("direct")),
    ).toBe(true);
  });

  it("D3-SET-005 marks the simulation group and the fields of the training profiles as common", () => {
    const common = monitorD3SetupFields
      .filter((field) => field.frequency === "common")
      .map((field) => field.path);
    expect([...common].sort(comparePaths)).toEqual(
      [
        "general.profileName",
        "manual.impedanceIndicator",
        "manual.monitorPara",
        "manual.therapyAccess",
        "manual.therapyPassword",
        "simulation.battery1",
        "simulation.mains",
        "simulation.padImpedanceOhm",
        "simulation.therapyCable",
      ].sort(comparePaths),
    );
  });

  it("D3-SET-005 uses the control that fits the schema of the leaf", () => {
    for (const [path, control] of EXPECTED_CONTROL) {
      expect(descriptorOf(path)?.control, path).toBe(control);
    }
    for (const field of monitorD3SetupFields) {
      if (field.control === "toggle") {
        expect(schemaAt(MonitorD3SetupProfileSchema, field.path)?.type, field.path).toBe("boolean");
      }
    }
    expect(
      monitorD3SetupFields.filter((field) => field.control === "pin").map((field) => field.path),
    ).toEqual(["manual.therapyPassword"]);
  });

  it("D3-SET-005 reads segmented and select choices from the schema, labels them and refuses other values", () => {
    for (const field of monitorD3SetupFields) {
      if (field.control !== "segmented" && field.control !== "select") {
        continue;
      }
      const choices = schemaChoiceValues(MonitorD3SetupProfileSchema, field.path);
      const fieldSchema = schemaAt(MonitorD3SetupProfileSchema, field.path);
      expect(choices.length, field.path).toBeGreaterThan(0);
      expect(field.control, field.path).toBe(
        choices.length <= SEGMENTED_LIMIT ? "segmented" : "select",
      );
      for (const choice of choices) {
        expect(fieldSchema?.safeParse(choice).success, `${field.path} ${String(choice)}`).toBe(
          true,
        );
      }
      expect(fieldSchema?.safeParse("not-a-choice").success, field.path).toBe(false);
    }
  });
});

describe("MonitorD3 setup labels", () => {
  it("D3-SET-005 gives every group of the descriptors a name in English, Czech and Ukrainian", () => {
    for (const group of GROUPS) {
      const key = setupGroupLabelKey(group);
      expect(key, group).toBeDefined();
      const [english = "", czech = "", ukrainian = ""] = textsOf(key ?? "device.monitorD3.name");
      expect(english.length, group).toBeGreaterThan(0);
      expect(czech.length, group).toBeGreaterThan(0);
      expect(ukrainian.length, group).toBeGreaterThan(0);
    }
    expect(setupGroupLabelKey("nobody")).toBeUndefined();
    expect(monitorD3.setupLabels?.group("ecg")).toBe("device.monitorD3.setup.groups.ecg");
    expect(monitorD3.setupLabels?.derivedResult("startMode", "aed")).toBeUndefined();
  });

  it("D3-SET-005 labels every closed choice value of the schema in English, Czech and Ukrainian", () => {
    let labelled = 0;
    for (const field of monitorD3SetupFields) {
      for (const choice of schemaChoiceValues(MonitorD3SetupProfileSchema, field.path)) {
        const key = setupOptionLabelKey(field.path, choice);
        expect(key, `${field.path} ${String(choice)}`).toBeDefined();
        for (const text of textsOf(key ?? "device.monitorD3.name")) {
          expect(text.length, `${field.path} ${String(choice)}`).toBeGreaterThan(0);
        }
        labelled += 1;
      }
    }
    expect(labelled).toBe(LABELLED_CHOICES);
  });

  it("D3-SET-005 uses the on-screen texts of the tables as the English option texts", () => {
    const labelled: readonly (readonly [string, string | number, string])[] = [
      ["general.patientCategory", "adult", "Adu"],
      ["general.patientCategory", "pediatric", "Ped"],
      ["ecg.leadSet", "threeLead", "3-Lead"],
      ["ecg.leadSet", "fiveLead", "5-Lead"],
      ["ecg.gain", "x0.25", "X 0.25"],
      ["ecg.gain", "x0.5", "X 0.5"],
      ["ecg.gain", "x1", "X 1"],
      ["ecg.gain", "x2", "X 2"],
      ["ecg.gain", "x4", "X 4"],
      ["ecg.gain", "auto", "Auto"],
      ["ecg.sweepMmPerS", 6.25, "6.25 mm/s"],
      ["spo2.sensitivity", "high", "High"],
      ["spo2.sensitivity", "med", "Med"],
      ["spo2.sensitivity", "low", "Low"],
      ["alarms.hr.level", "medium", "Med"],
      ["alarms.pr.level", "low", "Low"],
      ["alarms.pauseTime", "permanent", "Permanent"],
      ["alarms.pauseTime", 5, "5 min"],
      ["nibp.interval", "manual", "Manual"],
      ["nibp.interval", 2.5, "2.5 min"],
      ["nibp.interval", 60, "1 h"],
      ["nibp.interval", 90, "1.5 h"],
      ["nibp.interval", 480, "8 h"],
      ["co2.scaleMmHg", 50, "50"],
      ["co2.scaleKpa", 2, "2.0"],
      ["co2.scaleKpa", 10, "10.0"],
      ["co2.apneaTimeS", 20, "20 s"],
      ["manual.monitorPara", "spo2", "SpO2"],
      ["manual.monitorPara", "nibp", "NIBP"],
      ["manual.monitorPara", "co2", "CO2"],
      ["manual.monitorPara", "off", "Off"],
      ["manual.defaultEnergyAdu", 200, "200 J"],
      ["aed.voicePromptIntervalS", "off", "Off"],
      ["pacer.defaultMode", "demand", "Demand Mode"],
      ["pacer.defaultMode", "fixed", "Fixed Mode"],
      ["pacer.outputStep", 5, "5 mA"],
      ["pacer.pulseWidth", 40, "40 ms"],
      ["cpr.modeAdu", "30:2", "30:2"],
      ["cpr.modePed", "15:2", "15:2"],
      ["cpr.modeAdu", "compressionOnly", "Compression only"],
    ];
    for (const [path, value, text] of labelled) {
      const key = setupOptionLabelKey(path, value);
      expect(catalogueText("en", key ?? ""), `${path} ${String(value)}`).toBe(text);
    }
    expect(setupOptionLabelKey("general.profileName", "Adult ICU")).toBeUndefined();
    expect(setupOptionLabelKey("nobody.nothing", "x")).toBeUndefined();
  });

  it("writes the decimal separator as a point in every language", () => {
    for (const path of ["ecg.sweepMmPerS", "co2.sweepMmPerS", "nibp.interval", "co2.scaleKpa"]) {
      for (const choice of schemaChoiceValues(MonitorD3SetupProfileSchema, path)) {
        for (const text of textsOf(setupOptionLabelKey(path, choice) ?? "")) {
          expect(text, `${path} ${String(choice)}`).not.toContain(",");
        }
      }
    }
  });

  it("translates the labels and the option texts of Czech and Ukrainian, not only the English ones", () => {
    expect(textsOf("device.monitorD3.setup.general.language")).toEqual([
      "Language",
      "Jazyk",
      "Мова",
    ]);
    expect(textsOf("device.monitorD3.setup.choices.level.high")).toEqual([
      "High",
      "Vysoká",
      "Висока",
    ]);
    expect(textsOf("device.monitorD3.setup.alarms.hr.adu.high")).toEqual([
      "HR: Adu upper limit",
      "HR: horní mez (Adu)",
      "HR: верхня межа (Adu)",
    ]);
    expect(textsOf("device.monitorD3.setup.choices.cprMode.compressionOnly")).toEqual([
      "Compression only",
      "Pouze komprese",
      "Лише компресії",
    ]);
  });

  it("uses the Ukrainian apostrophe and no ASCII one in the Ukrainian texts of the device", () => {
    const text = JSON.stringify(catalogueNode("uk", "device.monitorD3"));
    expect(text.length).toBeGreaterThan(1000);
    expect(text).not.toContain("'");
  });

  it("states in the profile hint that the Simulation group applies at once and the rest at the next power-on", () => {
    const [english = "", czech = "", ukrainian = ""] = textsOf("device.monitorD3.profileHint");
    expect(monitorD3.profileHintKey).toBe("device.monitorD3.profileHint");
    expect(english).toBe(
      "Items of the Simulation group apply at once; other settings apply at the next power-on.",
    );
    expect(czech).toContain("Simulace");
    expect(czech).toContain("hned");
    expect(ukrainian).toContain("Симуляція");
    expect(ukrainian).toContain("одразу");
  });
});
