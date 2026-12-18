import { describe, expect, it } from "vitest";

import { schemaAt, schemaChoiceValues, schemaLeafPaths } from "@openresus/device-sdk";
import type { SetupFieldControl } from "@openresus/device-sdk";
import { MonitorB8SetupProfileSchema, monitorB8FactoryProfile } from "@openresus/protocol";

import { catalogueText } from "./catalogue.test-support.js";
import { monitorB8 } from "./definition.js";
import { setupGroupLabelKey, setupOptionLabelKey } from "./setup-choice-labels.js";
import { monitorB8SetupFields } from "./setup-fields.js";

const SPEC_FILES = import.meta.glob<string>(
  [
    "../../../docs/devices/monitor-b8/03-power-and-setup.md",
    "../../../docs/devices/monitor-b8/04-monitoring.md",
    "../../../docs/devices/monitor-b8/05-alarms.md",
    "../../../docs/devices/monitor-b8/10-twelve-lead.md",
    "../../../docs/devices/monitor-b8/12-messages-and-sounds.md",
  ],
  { query: "?raw", import: "default", eager: true },
);

/** One row of the configuration tables of the specification: a requirement and its schema field. */
interface SpecRow {
  readonly id: string;
  readonly field: string;
}

/** The profile-field rows of the configuration tables: the first cell is the requirement and the second the schema field in backticks. */
function specRows(): readonly SpecRow[] {
  return Object.values(SPEC_FILES)
    .flatMap((text) => text.split("\n"))
    .flatMap((line) => {
      const cells = line.split("|").map((cell) => cell.trim());
      const id = cells[1] ?? "";
      const field = /^`([A-Za-z0-9.]+)`$/u.exec(cells[2] ?? "")?.[1];
      return /^B8-SET-\d{3}$/u.test(id) && field !== undefined ? [{ id, field }] : [];
    });
}

const SPEC_ROWS = specRows();

/** The profile-field requirements of the configuration tables, in the group order of B8-SET-005 and the row order of the tables. */
const PROFILE_FIELD_IDS = [
  "B8-SET-010",
  "B8-SET-011",
  "B8-SET-100",
  "B8-SET-101",
  "B8-SET-102",
  "B8-SET-103",
  "B8-SET-104",
  "B8-SET-105",
  "B8-SET-106",
  "B8-SET-107",
  "B8-SET-110",
  "B8-SET-111",
  "B8-SET-112",
  "B8-SET-113",
  "B8-SET-120",
  "B8-SET-121",
  "B8-SET-122",
  "B8-SET-123",
  "B8-SET-124",
  "B8-SET-125",
  "B8-SET-130",
  "B8-SET-131",
  "B8-SET-140",
  "B8-SET-141",
  "B8-SET-200",
  "B8-SET-201",
  "B8-SET-202",
  "B8-SET-203",
  "B8-SET-204",
  "B8-SET-205",
  "B8-SET-206",
  "B8-SET-207",
  "B8-SET-208",
  "B8-SET-209",
  "B8-SET-210",
  "B8-SET-211",
  "B8-SET-212",
  "B8-SET-213",
  "B8-SET-214",
  "B8-SET-215",
  "B8-SET-216",
  "B8-SET-217",
  "B8-SET-218",
  "B8-SET-219",
  "B8-SET-220",
  "B8-SET-221",
  "B8-SET-222",
  "B8-SET-223",
  "B8-SET-224",
  "B8-SET-225",
  "B8-SET-226",
  "B8-SET-227",
  "B8-SET-228",
  "B8-SET-229",
  "B8-SET-230",
  "B8-SET-231",
  "B8-SET-300",
  "B8-SET-301",
  "B8-SET-303",
  "B8-SET-350",
  "B8-SET-020",
  "B8-SET-021",
];

/** The groups in the order of B8-SET-005. */
const GROUPS = [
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
];

/** The alarm limit objects with the requirement of each (B8-SET-200 to B8-SET-210). */
const LIMIT_OBJECTS: readonly (readonly [string, string])[] = [
  ["hr", "B8-SET-200"],
  ["hrCritical", "B8-SET-201"],
  ["spo2", "B8-SET-202"],
  ["spo2Critical", "B8-SET-203"],
  ["prSpo2", "B8-SET-204"],
  ["nibpSys", "B8-SET-205"],
  ["nibpMean", "B8-SET-206"],
  ["nibpDia", "B8-SET-207"],
  ["etco2", "B8-SET-208"],
  ["rrCo2", "B8-SET-209"],
  ["t1", "B8-SET-210"],
];

/** The locales of the catalogues (MD-15). */
const LOCALES = ["en", "cs", "uk"] as const;

/** The control of a sample of leaves as the specification and the schema ask for it. */
const EXPECTED_CONTROL = new Map<string, SetupFieldControl>([
  ["general.language", "segmented"],
  ["general.profileName", "text"],
  ["ecg.ecg1Lead", "select"],
  ["ecg.size", "segmented"],
  ["ecg.hemoSweepSpeedMmPerS", "segmented"],
  ["ecg.beatVolume", "number"],
  ["ecg.beatSource", "segmented"],
  ["ecg.primaryHrSource", "segmented"],
  ["spo2.size", "segmented"],
  ["spo2.showPulseRate", "toggle"],
  ["spo2.averagingS", "select"],
  ["spo2.variableBeatToneSource", "segmented"],
  ["nibp.cycleTimeMin", "select"],
  ["nibp.displayFormat", "segmented"],
  ["nibp.cuffSize", "segmented"],
  ["nibp.autoInitialInflate", "toggle"],
  ["nibp.initPressureMmHg", "number"],
  ["co2.scaleMaxMmHg", "segmented"],
  ["co2.sweepSpeedMmPerS", "select"],
  ["temperature.measurement", "toggle"],
  ["temperature.label", "select"],
  ["alarms.hr.enabled", "toggle"],
  ["alarms.hr.high", "number"],
  ["alarms.t1.low", "number"],
  ["alarms.apneaLimitS", "number"],
  ["alarms.priority.tachy", "segmented"],
  ["alarms.priority.spo2ProbeOff", "segmented"],
  ["alarms.audioOffGroup", "select"],
  ["alarms.pauseExtendedMin", "segmented"],
  ["alarms.latching", "segmented"],
  ["alarms.techDeactivation", "toggle"],
  ["alarms.lowToneRepeat", "segmented"],
  ["sounds.touchVolume", "number"],
  ["sounds.alarmToneSet", "segmented"],
  ["twelveLead.patientDataRequired", "toggle"],
  ["simulation.mains", "toggle"],
  ["simulation.startMode", "segmented"],
]);

/** A segmented control shows at most this many choices; longer lists use a select. */
const SEGMENTED_LIMIT = 4;

function comparePaths(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/** The leaves of the profile schema that belong to a schema field of the specification. */
function leavesOf(field: string): readonly string[] {
  return schemaLeafPaths(MonitorB8SetupProfileSchema).filter(
    (path) => path === field || path.startsWith(`${field}.`),
  );
}

function descriptorOf(path: string): (typeof monitorB8SetupFields)[number] | undefined {
  return monitorB8SetupFields.find((field) => field.path === path);
}

/** The text of a catalogue key in each locale; an empty string for a missing key. */
function textsOf(key: string): readonly string[] {
  return LOCALES.map((locale) => catalogueText(locale, key) ?? "");
}

describe("MonitorB8 setup field descriptors", () => {
  it("B8-SET-005 has one descriptor per leaf of the setup profile schema and no extras", () => {
    const described = monitorB8SetupFields.map((field) => field.path);
    expect([...described].sort(comparePaths)).toEqual([
      ...schemaLeafPaths(MonitorB8SetupProfileSchema),
    ]);
    expect(new Set(described).size).toBe(described.length);
    expect(described).toHaveLength(84);
    expect(monitorB8.setupFields.map((field) => field.path)).toEqual(described);
  });

  it("B8-SET-005 reads the profile-field rows from the configuration tables of the specification", () => {
    expect(SPEC_ROWS.map((row) => row.id).sort()).toEqual([...PROFILE_FIELD_IDS].sort());
    expect(new Set(PROFILE_FIELD_IDS).size).toBe(62);
  });

  it("B8-SET-005 lists the groups in the order of the specification and every leaf in the order of the tables", () => {
    const groups = [...new Set(monitorB8SetupFields.map((field) => field.group))];
    expect(groups).toEqual(GROUPS);
    const ids = [...new Set(monitorB8SetupFields.map((field) => field.requirementId))];
    expect(ids).toEqual(PROFILE_FIELD_IDS);
    for (const field of monitorB8SetupFields) {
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

  it("B8-SET-005 lists every descriptor requirement in the conformance matrix with this test", () => {
    expect(PROFILE_FIELD_IDS.every((id) => SPEC_ROWS.some((row) => row.id === id))).toBe(true);
  });

  it("B8-SET-200 describes a limit object as three leaves with one requirement", () => {
    for (const [object, id] of LIMIT_OBJECTS) {
      for (const leaf of ["enabled", "high", "low"]) {
        expect(descriptorOf(`alarms.${object}.${leaf}`)?.requirementId, `${object}.${leaf}`).toBe(
          id,
        );
      }
      expect(descriptorOf(`alarms.${object}.enabled`)?.control).toBe("toggle");
      expect(descriptorOf(`alarms.${object}.high`)?.control).toBe("number");
      expect(descriptorOf(`alarms.${object}.low`)?.control).toBe("number");
    }
    expect(LIMIT_OBJECTS).toHaveLength(11);
  });

  it("B8-SET-001 applies a change at the next power-on", () => {
    for (const field of monitorB8SetupFields.filter(
      (candidate) => candidate.group !== "simulation",
    )) {
      expect(field.applies, field.path).toBe("nextPowerOn");
    }
    expect(descriptorOf("general.language")?.applies).toBe("nextPowerOn");
    expect(descriptorOf("alarms.hr.low")?.applies).toBe("nextPowerOn");
  });

  it("B8-SET-002 applies the fields of the simulation group at once", () => {
    const immediate = monitorB8SetupFields
      .filter((field) => field.applies === "immediately")
      .map((field) => field.path);
    expect(immediate).toEqual(["simulation.mains", "simulation.startMode"]);
    expect(descriptorOf("simulation.mains")).toMatchObject({
      control: "toggle",
      requirementId: "B8-SET-020",
    });
    expect(descriptorOf("simulation.startMode")).toMatchObject({
      control: "segmented",
      requirementId: "B8-SET-021",
    });
  });

  it("B8-SET-301 shows the alarm tone set disabled and every other field enabled", () => {
    const tone = descriptorOf("sounds.alarmToneSet");
    expect(tone?.enabledWhen?.(monitorB8FactoryProfile)).toBe(false);
    expect(schemaChoiceValues(MonitorB8SetupProfileSchema, "sounds.alarmToneSet")).toEqual([
      "legacy",
    ]);
    const others = monitorB8SetupFields.filter((field) => field.path !== "sounds.alarmToneSet");
    expect(others.every((field) => field.enabledWhen === undefined)).toBe(true);
  });

  it("B8-SET-005 marks the simulation group and the fields of the training profiles as common", () => {
    const common = monitorB8SetupFields
      .filter((field) => field.frequency === "common")
      .map((field) => field.path);
    expect([...common].sort(comparePaths)).toEqual(
      [
        "general.profileName",
        "ecg.beatVolume",
        ...["hr", "spo2", "nibpSys", "rrCo2", "t1"].flatMap((object) =>
          ["enabled", "high", "low"].map((leaf) => `alarms.${object}.${leaf}`),
        ),
        "simulation.mains",
        "simulation.startMode",
      ].sort(comparePaths),
    );
  });

  it("B8-SET-005 uses the control that fits the schema of the leaf", () => {
    for (const [path, control] of EXPECTED_CONTROL) {
      expect(descriptorOf(path)?.control, path).toBe(control);
    }
    for (const field of monitorB8SetupFields) {
      if (field.control === "toggle") {
        expect(schemaAt(MonitorB8SetupProfileSchema, field.path)?.type, field.path).toBe("boolean");
      }
    }
    expect(monitorB8SetupFields.every((field) => field.control !== "pin")).toBe(true);
  });

  it("B8-SET-005 reads segmented and select choices from the schema, labels them and refuses other values", () => {
    for (const field of monitorB8SetupFields) {
      if (field.control !== "segmented" && field.control !== "select") {
        continue;
      }
      const choices = schemaChoiceValues(MonitorB8SetupProfileSchema, field.path);
      const fieldSchema = schemaAt(MonitorB8SetupProfileSchema, field.path);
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

describe("MonitorB8 setup labels", () => {
  it("gives every group of the descriptors a name in English, Czech and Ukrainian", () => {
    for (const group of GROUPS) {
      const key = setupGroupLabelKey(group);
      expect(key, group).toBeDefined();
      for (const text of textsOf(key ?? "device.monitorB8.name")) {
        expect(text.length, group).toBeGreaterThan(0);
      }
    }
    expect(setupGroupLabelKey("nobody")).toBeUndefined();
    expect(setupGroupLabelKey("display")).toBeUndefined();
    expect(monitorB8.setupLabels?.group("ecg")).toBe("device.monitorB8.setup.group.ecg");
    expect(monitorB8.setupLabels?.derivedResult("startMode", "aed")).toBeUndefined();
  });

  it("labels every closed choice value of the schema in English, Czech and Ukrainian", () => {
    let labelled = 0;
    for (const field of monitorB8SetupFields) {
      for (const choice of schemaChoiceValues(MonitorB8SetupProfileSchema, field.path)) {
        const key = setupOptionLabelKey(field.path, choice);
        expect(key, `${field.path} ${String(choice)}`).toBeDefined();
        for (const text of textsOf(key ?? "device.monitorB8.name")) {
          expect(text.length, `${field.path} ${String(choice)}`).toBeGreaterThan(0);
        }
        labelled += 1;
      }
    }
    expect(labelled).toBe(148);
  });

  it("uses the on-screen texts of the tables as the English option texts", () => {
    const labelled: readonly (readonly [string, string | number, string])[] = [
      ["ecg.size", "0.5x", "0.5x"],
      ["spo2.size", "8x", "8x"],
      ["ecg.hemoSweepSpeedMmPerS", 25, "25 mm/s"],
      ["co2.sweepSpeedMmPerS", 0.625, "0.625 mm/s"],
      ["ecg.primaryHrSource", "auto", "AUTO"],
      ["ecg.primaryHrSource", "pleth", "Pleth"],
      ["ecg.beatSource", "primaryHr", "Primary HR"],
      ["nibp.displayFormat", "sysDiaMean", "Sys/Dia (Mean)"],
      ["nibp.displayFormat", "meanSysDia", "(Mean) Sys/Dia"],
      ["nibp.cycleTimeMin", 2.5, "2.5 min"],
      ["nibp.cycleTimeMin", 60, "1 h"],
      ["nibp.cycleTimeMin", 240, "4 h"],
      ["co2.scaleMaxMmHg", 75, "0 - 75"],
      ["spo2.averagingS", 16, "16 s"],
      ["temperature.label", "AirW", "AirW"],
      ["alarms.audioOffGroup", "apneaEcg", "Apnea & ECG Audio Off"],
      ["alarms.audioOffGroup", "none", "None"],
      ["alarms.latching", "highOnly", "High priority only"],
      ["spo2.variableBeatToneSource", "off", "Off"],
      ["simulation.startMode", "instant", "Instant"],
    ];
    for (const [path, value, text] of labelled) {
      const key = setupOptionLabelKey(path, value);
      expect(catalogueText("en", key ?? ""), `${path} ${String(value)}`).toBe(text);
    }
    expect(setupOptionLabelKey("general.profileName", "Adult ICU")).toBeUndefined();
    expect(setupOptionLabelKey("nobody.nothing", "x")).toBeUndefined();
  });

  it("B8-SCR-116 writes the decimal separator as a point in every language", () => {
    for (const path of ["ecg.hemoSweepSpeedMmPerS", "co2.sweepSpeedMmPerS", "nibp.cycleTimeMin"]) {
      for (const choice of schemaChoiceValues(MonitorB8SetupProfileSchema, path)) {
        for (const text of textsOf(setupOptionLabelKey(path, choice) ?? "")) {
          expect(text, `${path} ${String(choice)}`).not.toContain(",");
        }
      }
    }
    const [english = "", czech = "", ukrainian = ""] = textsOf(
      setupOptionLabelKey("ecg.hemoSweepSpeedMmPerS", 12.5) ?? "",
    );
    expect([english, czech, ukrainian]).toEqual(["12.5 mm/s", "12.5 mm/s", "12.5 mm/s"]);
  });

  it("translates the labels and the option texts of Czech and Ukrainian, not only the English ones", () => {
    expect(textsOf("device.monitorB8.setup.field.general.language")).toEqual([
      "Language",
      "Jazyk",
      "Мова",
    ]);
    expect(textsOf("device.monitorB8.setup.choice.priority.high")).toEqual([
      "High",
      "Vysoká",
      "Високий",
    ]);
    expect(textsOf("device.monitorB8.setup.field.alarms.hr.high")).toEqual([
      "HR: upper limit",
      "HR: horní mez",
      "HR: верхня межа",
    ]);
  });

  it("states in the profile hint that the Simulation group applies at once and the rest at the next power-on", () => {
    const [english = "", czech = "", ukrainian = ""] = textsOf("device.monitorB8.profileHint");
    expect(monitorB8.profileHintKey).toBe("device.monitorB8.profileHint");
    expect(english).toBe(
      "Items of the Simulation group apply at once; other settings apply at the next power-on.",
    );
    expect(czech).toContain("Simulace");
    expect(czech).toContain("hned");
    expect(ukrainian).toContain("Симуляція");
    expect(ukrainian).toContain("одразу");
  });

  it("names the model MonitorB8 in every language", () => {
    expect(textsOf("device.monitorB8.name")).toEqual(["MonitorB8", "MonitorB8", "MonitorB8"]);
  });
});
