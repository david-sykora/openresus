import { describe, expect, it } from "vitest";

import { schemaAt, schemaChoiceValues, schemaLeafPaths } from "@openresus/device-sdk";
import type { SetupFieldControl } from "@openresus/device-sdk";
import type { TranslationKey } from "@openresus/i18n";
import { MonitorC3SetupProfileSchema, monitorC3FactoryProfile } from "@openresus/protocol";

import { catalogueText } from "./catalogue.test-support.js";
import { monitorC3 } from "./definition.js";
import { setupGroupLabelKey, setupOptionLabelKey } from "./setup-choice-labels.js";
import { IMMEDIATE_SETUP_PATHS, monitorC3SetupFields } from "./setup-fields.js";

const SPEC_FILES = import.meta.glob<string>(
  "../../../docs/devices/monitor-c3/03-power-and-setup.md",
  { query: "?raw", import: "default", eager: true },
);
const CONFORMANCE_FILES = import.meta.glob<string>(
  "../../../docs/devices/monitor-c3/conformance.md",
  { query: "?raw", import: "default", eager: true },
);

/** One row of the factory-defaults tables of the specification: a requirement and its schema field. */
interface SpecRow {
  readonly id: string;
  readonly field: string;
}

const SECTION_START = "### Factory defaults (profile fields)";
const SECTION_END = "### Device settings that are not profile fields";

/**
 * The profile-field rows of the factory-defaults tables (03-power-and-setup): the first cell is the
 * requirement and the third the schema field in backticks.
 */
function specRows(): readonly SpecRow[] {
  const text = Object.values(SPEC_FILES).join("");
  const section = text.slice(text.indexOf(SECTION_START), text.indexOf(SECTION_END));
  return section.split("\n").flatMap((line) => {
    const cells = line.split("|").map((cell) => cell.trim());
    const id = cells[1] ?? "";
    const field = /^`([A-Za-z0-9.]+)`$/u.exec(cells[3] ?? "")?.[1];
    return /^C3-SET-\d{3}$/u.test(id) && field !== undefined ? [{ id, field }] : [];
  });
}

const SPEC_ROWS = specRows();

/** The profile-field requirements of the factory-defaults tables, in table order (C3-SET-005). */
const PROFILE_FIELD_IDS = [
  "C3-SET-010",
  "C3-SET-023",
  "C3-SET-040",
  "C3-SET-041",
  "C3-SET-042",
  "C3-SET-043",
  "C3-SET-048",
  "C3-SET-051",
  "C3-SET-044",
  "C3-SET-045",
  "C3-SET-046",
  "C3-SET-047",
  "C3-SET-057",
  "C3-SET-055",
  "C3-SET-056",
  "C3-SET-060",
  "C3-SET-065",
  "C3-SET-066",
  "C3-SET-067",
  "C3-SET-068",
  "C3-SET-070",
  "C3-SET-071",
  "C3-SET-072",
  "C3-SET-073",
  "C3-SET-075",
  "C3-SET-076",
  "C3-SET-074",
  "C3-SET-080",
  "C3-SET-082",
  "C3-SET-083",
  "C3-SET-085",
  "C3-SET-086",
  "C3-SET-087",
  "C3-SET-088",
  "C3-SET-089",
  "C3-SET-096",
  "C3-SET-100",
  "C3-SET-101",
  "C3-SET-102",
  "C3-SET-103",
  "C3-SET-112",
  "C3-SET-104",
  "C3-SET-105",
  "C3-SET-108",
  "C3-SET-109",
  "C3-SET-110",
  "C3-SET-113",
  "C3-SET-106",
  "C3-SET-107",
  "C3-SET-120",
  "C3-SET-122",
  "C3-SET-136",
  "C3-SET-137",
  "C3-SET-138",
  "C3-SET-139",
  "C3-SET-153",
  "C3-SET-154",
  "C3-SET-140",
  "C3-SET-146",
  "C3-SET-147",
  "C3-SET-141",
  "C3-SET-142",
  "C3-SET-145",
  "C3-SET-155",
  "C3-SET-159",
  "C3-SET-156",
  "C3-SET-158",
];
const CONFORMANCE = Object.values(CONFORMANCE_FILES).join("");

/** The leaves of the profile schema that belong to a schema field of the specification. */
function leavesOf(field: string): readonly string[] {
  return schemaLeafPaths(MonitorC3SetupProfileSchema).filter(
    (path) => path === field || path.startsWith(`${field}.`),
  );
}

function comparePaths(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function descriptorOf(path: string): (typeof monitorC3SetupFields)[number] | undefined {
  return monitorC3SetupFields.find((field) => field.path === path);
}

function conformanceRow(id: string): string | undefined {
  return CONFORMANCE.split("\n").find((line) => line.startsWith(`| ${id} `));
}

/** The control of a leaf as the specification and the schema ask for it. */
const EXPECTED_CONTROL = new Map<string, SetupFieldControl>([
  ["system.language", "segmented"],
  ["display.colours", "segmented"],
  ["ecg.speedMmPerS", "segmented"],
  ["ecg.amplitude", "select"],
  ["ecg.qrsMarker", "toggle"],
  ["ecg.electrodeCode", "segmented"],
  ["qrsPulseTone.volume", "number"],
  ["qrsPulseTone.qrsTone", "segmented"],
  ["oximetry.averaging", "select"],
  ["co2.speedMmPerS", "segmented"],
  ["co2.scaleMaxMmHg", "segmented"],
  ["co2.unit", "segmented"],
  ["nibp.autoIntervalMin", "select"],
  ["nibp.initialPatient", "segmented"],
  ["nibp.initialPressureAdultMmHg", "number"],
  ["defib.autoEnergyManualAdultJ", "select"],
  ["defib.autoEnergyAedAdultJ", "select"],
  ["defib.preShockCprCompressions", "select"],
  ["metronome.adultCompressionRatePerMin", "number"],
  ["metronome.cprIntervalMin", "segmented"],
  ["metronome.ventilationToneVolume", "number"],
  ["metronome.autostartAed", "select"],
  ["voice.volume", "number"],
  ["access.manualDefibCode", "pin"],
  ["alarms.hrLimitsPerMin.low", "number"],
  ["alarms.nibpLimitsMmHg.diastolicHigh", "number"],
  ["simulation.battery1", "battery"],
  ["simulation.battery3", "battery"],
  ["simulation.mains", "toggle"],
  ["simulation.selfTestResult", "segmented"],
  ["simulation.nibpDurationProfile", "segmented"],
  ["simulation.startMode", "segmented"],
  ["simulation.qrsToneAtSwitchOn", "select"],
  ["telemetry.destinations", "siteList"],
  ["telemetry.defaultDestination", "text"],
]);

describe("MonitorC3 setup field descriptors", () => {
  it("C3-SET-005 has one descriptor per leaf of the setup profile schema and no extras", () => {
    const described = monitorC3SetupFields.map((field) => field.path);
    expect([...described].sort(comparePaths)).toEqual([
      ...schemaLeafPaths(MonitorC3SetupProfileSchema),
    ]);
    expect(new Set(described).size).toBe(described.length);
    expect(monitorC3.setupFields.map((field) => field.path)).toEqual(described);
  });

  it("C3-SET-005 reads the 67 profile-field rows from the factory-defaults tables of the specification", () => {
    expect(SPEC_ROWS.map((row) => row.id)).toEqual(PROFILE_FIELD_IDS);
    expect(new Set(PROFILE_FIELD_IDS).size).toBe(67);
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

  it.each(SPEC_ROWS)("$id has a label in English and Czech for $field", ({ field }) => {
    for (const path of leavesOf(field)) {
      const descriptor = descriptorOf(path);
      expect(descriptor, path).toBeDefined();
      if (descriptor === undefined) {
        continue;
      }
      expect((catalogueText("en", descriptor.labelKey) ?? "").length, path).toBeGreaterThan(0);
      expect((catalogueText("cs", descriptor.labelKey) ?? "").length, path).toBeGreaterThan(0);
      expect(catalogueText("cs", descriptor.labelKey) ?? "", path).not.toBe(
        catalogueText("en", descriptor.labelKey) ?? "",
      );
      if (descriptor.hintKey !== undefined) {
        expect((catalogueText("en", descriptor.hintKey) ?? "").length, path).toBeGreaterThan(0);
        expect((catalogueText("cs", descriptor.hintKey) ?? "").length, path).toBeGreaterThan(0);
      }
    }
  });

  it("C3-SET-005 lists every descriptor requirement in the conformance matrix", () => {
    for (const field of monitorC3SetupFields) {
      expect(conformanceRow(field.requirementId), field.path).toBeDefined();
      expect(conformanceRow(field.requirementId), field.path).toContain(
        "devices/monitor-c3/src/setup-fields.test.ts",
      );
    }
  });

  it("C3-SET-136 describes a limit pair as two leaves with one requirement", () => {
    const pairs = [
      ["alarms.hrLimitsPerMin", "C3-SET-136"],
      ["alarms.spo2LimitsPercent", "C3-SET-137"],
      ["alarms.prLimitsPerMin", "C3-SET-138"],
      ["alarms.co2LimitsMmHg", "C3-SET-139"],
      ["alarms.rrLimitsPerMin", "C3-SET-153"],
    ] as const;
    for (const [field, id] of pairs) {
      expect(descriptorOf(`${field}.low`)?.requirementId).toBe(id);
      expect(descriptorOf(`${field}.high`)?.requirementId).toBe(id);
    }
    const nibp = ["systolicLow", "systolicHigh", "diastolicLow", "diastolicHigh"];
    for (const leaf of nibp) {
      expect(descriptorOf(`alarms.nibpLimitsMmHg.${leaf}`)?.requirementId).toBe("C3-SET-154");
    }
  });

  it("C3-SET-001 applies a change at the next power-on, except the simulation fields that apply at once", () => {
    const immediate = monitorC3SetupFields
      .filter((field) => field.applies === "immediately")
      .map((field) => field.path);
    expect([...immediate].sort(comparePaths)).toEqual(
      [...IMMEDIATE_SETUP_PATHS].sort(comparePaths),
    );
    expect(immediate.every((path) => path.startsWith("simulation."))).toBe(true);
    expect(descriptorOf("simulation.selfTestResult")?.applies).toBe("nextPowerOn");
    expect(descriptorOf("simulation.startMode")?.applies).toBe("nextPowerOn");
    expect(descriptorOf("system.language")?.applies).toBe("nextPowerOn");
  });

  it("C3-SET-155 describes the start mode as a common segmented simulation field with the hint of both values", () => {
    expect(descriptorOf("simulation.startMode")).toMatchObject({
      group: "simulation",
      control: "segmented",
      frequency: "common",
      applies: "nextPowerOn",
      requirementId: "C3-SET-155",
      hintKey: "device.monitorC3.setup.hint.simulation.startMode",
    });
    expect(catalogueText("cs", "device.monitorC3.setup.hint.simulation.startMode")).toBe(
      "Okamžitý: po zapnutí je monitor hned připravený, úvodní obrazovka a autotest se přeskočí. Realistický: celý start (21 s).",
    );
    expect(catalogueText("en", "device.monitorC3.setup.hint.simulation.startMode")).toContain(
      "(21 s)",
    );
    // The start-up tone is silent in 1.0 while its status is `unsure` (C3-SND-024, OQ-544), so the hint promises no tone.
    expect(catalogueText("en", "device.monitorC3.setup.hint.simulation.startMode")).not.toContain(
      "tone",
    );
    expect(setupOptionLabelKey("simulation.startMode", "instant")).toBe(
      "device.monitorC3.setup.choice.startMode.instant",
    );
    expect(catalogueText("cs", "device.monitorC3.setup.choice.startMode.realistic")).toBe(
      "Realistický",
    );
  });

  it("C3-SET-002 applies the battery slots, mains and the NIBP duration at once", () => {
    expect(descriptorOf("simulation.battery1")?.applies).toBe("immediately");
    expect(descriptorOf("simulation.battery2")?.applies).toBe("immediately");
    expect(descriptorOf("simulation.battery3")?.applies).toBe("immediately");
    expect(descriptorOf("simulation.mains")?.applies).toBe("immediately");
    expect(descriptorOf("simulation.nibpDurationProfile")?.applies).toBe("immediately");
  });

  it("C3-SET-087 greys the preShock CPR metronome while the compressions are none", () => {
    const metronome = descriptorOf("defib.preShockCprMetronome");
    expect(metronome?.enabledWhen?.(monitorC3FactoryProfile)).toBe(false);
    const withCompressions = {
      ...monitorC3FactoryProfile,
      defib: { ...monitorC3FactoryProfile.defib, preShockCprCompressions: 10 },
    };
    expect(MonitorC3SetupProfileSchema.safeParse(withCompressions).success).toBe(true);
    expect(metronome?.enabledWhen?.(MonitorC3SetupProfileSchema.parse(withCompressions))).toBe(
      true,
    );
    const others = monitorC3SetupFields.filter(
      (field) => field.path !== metronome?.path && field.path !== "telemetry.destinations",
    );
    expect(others.every((field) => field.enabledWhen === undefined)).toBe(true);
  });

  it("C3-SET-156 shows the destinations list greyed: the settings form cannot edit a list of entries yet (OQ-859)", () => {
    const destinations = descriptorOf("telemetry.destinations");
    expect(destinations?.control).toBe("siteList");
    expect(destinations?.enabledWhen?.(monitorC3FactoryProfile)).toBe(false);
    expect(destinations?.applies).toBe("nextPowerOn");
    expect(descriptorOf("telemetry.defaultDestination")?.control).toBe("text");
  });

  it("C3-SET-005 marks the simulation group and the fields of the training profiles as common", () => {
    const common = monitorC3SetupFields
      .filter((field) => field.frequency === "common")
      .map((field) => field.path);
    expect([...common].sort(comparePaths)).toEqual([
      "access.manualDefibCodeRequired",
      "metronome.autostartManual",
      "nibp.autoEnabled",
      "simulation.battery1",
      "simulation.battery2",
      "simulation.battery3",
      "simulation.mains",
      "simulation.nibpDurationProfile",
      "simulation.qrsToneAtSwitchOn",
      "simulation.selfTestResult",
      "simulation.startMode",
    ]);
  });

  it("C3-SET-159 describes the QRS/pulse tone at switch-on as a common select of the simulation group with the softkey steps and labels in both languages", () => {
    const descriptor = monitorC3SetupFields.find(
      (field) => field.path === "simulation.qrsToneAtSwitchOn",
    );
    expect(descriptor).toMatchObject({
      group: "simulation",
      control: "select",
      frequency: "common",
      applies: "nextPowerOn",
      requirementId: "C3-SET-159",
      hintKey: "device.monitorC3.setup.hint.simulation.qrsToneAtSwitchOn",
    });
    expect(schemaChoiceValues(MonitorC3SetupProfileSchema, "simulation.qrsToneAtSwitchOn")).toEqual(
      ["4", "6", "8", "10", "off"],
    );
    expect(catalogueText("en", "device.monitorC3.setup.field.simulation.qrsToneAtSwitchOn")).toBe(
      "QRS/pulse tone at switch-on",
    );
    expect(catalogueText("cs", "device.monitorC3.setup.field.simulation.qrsToneAtSwitchOn")).toBe(
      "Tón QRS/pulzu po zapnutí",
    );
    expect(setupOptionLabelKey("simulation.qrsToneAtSwitchOn", "off")).toBe(
      "device.monitorC3.setup.choice.off",
    );
    expect(setupOptionLabelKey("simulation.qrsToneAtSwitchOn", "6")).toBe(
      "device.monitorC3.setup.choice.qrsStep.6",
    );
    expect(catalogueText("cs", "device.monitorC3.setup.choice.qrsStep.6")).toBe("6");
  });

  it("C3-SET-005 uses the control that fits the schema of the leaf", () => {
    for (const [path, control] of EXPECTED_CONTROL) {
      expect(descriptorOf(path)?.control, path).toBe(control);
    }
    for (const field of monitorC3SetupFields) {
      if (field.control === "toggle") {
        expect(schemaAt(MonitorC3SetupProfileSchema, field.path)?.type, field.path).toBe("boolean");
      }
    }
  });

  it("C3-SET-005 reads segmented and select choices from the schema and labels them", () => {
    const segmentedLimit = 4;
    for (const field of monitorC3SetupFields) {
      if (field.control !== "segmented" && field.control !== "select") {
        continue;
      }
      const choices = schemaChoiceValues(MonitorC3SetupProfileSchema, field.path);
      const fieldSchema = schemaAt(MonitorC3SetupProfileSchema, field.path);
      expect(choices.length, field.path).toBeGreaterThan(0);
      expect(field.control, field.path).toBe(
        choices.length <= segmentedLimit ? "segmented" : "select",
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

describe("MonitorC3 setup labels", () => {
  it("C3-SET-005 gives every group of the descriptors a name in English and Czech", () => {
    const groups = new Set(monitorC3SetupFields.map((field) => field.group));
    expect([...groups]).toEqual([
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
    for (const group of groups) {
      const key = setupGroupLabelKey(group);
      expect(key, group).toBeDefined();
      expect(
        (catalogueText("en", key ?? "device.monitorC3.name") ?? "").length,
        group,
      ).toBeGreaterThan(0);
      expect(
        (catalogueText("cs", key ?? "device.monitorC3.name") ?? "").length,
        group,
      ).toBeGreaterThan(0);
    }
    expect(setupGroupLabelKey("nobody")).toBeUndefined();
    expect(monitorC3.setupLabels?.group("ecg")).toBe("device.monitorC3.setup.group.ecg");
  });

  it("C3-SET-005 labels the closed choices of the fields that need a label and leaves the rest raw", () => {
    const labelled: readonly (readonly [string, string | number, string])[] = [
      ["system.language", "cs", "Czech"],
      ["display.colours", "inverted", "Inverted (dark palette)"],
      ["ecg.speedMmPerS", 12.5, "12.5 mm/s"],
      ["co2.speedMmPerS", 3.13, "3.13 mm/s"],
      ["ecg.amplitude", "auto", "Auto"],
      ["ecg.amplitude", 0.25, "x0.25"],
      ["qrsPulseTone.qrsTone", "tone3", "Tone 3"],
      ["oximetry.averaging", "2-4s", "2 - 4 s"],
      ["co2.scaleMaxMmHg", 80, "0 - 80"],
      ["nibp.autoIntervalMin", 15, "15 min"],
      ["defib.autoEnergyAedAdultJ", 200, "200 J"],
      ["defib.autoEnergyManualAdultJ", "off", "Off"],
      ["defib.preShockCprCompressions", "none", "None"],
      ["metronome.autostartManual", "adult30to2", "Adult 30:2"],
      ["simulation.nibpDurationProfile", "demo", "Demonstration (short)"],
    ];
    for (const [path, value, text] of labelled) {
      const key = setupOptionLabelKey(path, value);
      expect(key, `${path} ${String(value)}`).toBeDefined();
      expect(
        catalogueText("en", key ?? "device.monitorC3.name") ?? "",
        `${path} ${String(value)}`,
      ).toBe(text);
      expect((catalogueText("cs", key ?? "device.monitorC3.name") ?? "").length).toBeGreaterThan(0);
    }
    // A volume and a count have no label of their own: the form shows the value.
    expect(setupOptionLabelKey("qrsPulseTone.volume", 5)).toBeUndefined();
    expect(setupOptionLabelKey("defib.preShockCprCompressions", 10)).toBeUndefined();
    expect(setupOptionLabelKey("nobody.nothing", "x")).toBeUndefined();
    expect(monitorC3.setupLabels?.derivedResult("startMode", "aed")).toBeUndefined();
  });

  it("C3-SET-005 labels every value of every field that has a labelled family", () => {
    for (const field of monitorC3SetupFields) {
      if (field.control !== "segmented" && field.control !== "select") {
        continue;
      }
      for (const choice of schemaChoiceValues(MonitorC3SetupProfileSchema, field.path)) {
        const key: TranslationKey | undefined = setupOptionLabelKey(field.path, choice);
        const rawAllowed = typeof choice === "number" && key === undefined;
        expect(key !== undefined || rawAllowed, `${field.path} ${String(choice)}`).toBe(true);
      }
    }
  });
});
