import { describe, expect, it } from "vitest";

import { schemaAt, schemaChoiceValues, schemaLeafPaths } from "@openresus/device-sdk";
import { catalogues, createTranslator } from "@openresus/i18n";

import { IMMEDIATE_SETUP_PATHS } from "./immediate-setup.js";
import { setupOptionLabelKey } from "./setup-choice-labels.js";
import { monitorL15SetupFields } from "./setup-fields.js";
import { SetupProfileSchema } from "./setup-profile.js";

const CONFORMANCE_FILES = import.meta.glob<string>(
  "../../../docs/devices/monitor-l15/conformance.md",
  { query: "?raw", import: "default", eager: true },
);

/** Closed lists of at most this many values use a segmented control. A form convention. */
const SEGMENTED_CHOICE_LIMIT = 4;

const COMMON_PATHS = [
  "manual.manualAccess",
  "aed.passcode",
  "aed.initialCpr",
  "aed.initialCprTimeS",
  "aed.preShockCprS",
  "aed.stackedShocks",
  "aed.autoAnalyze",
  "aed.energyProtocolJ",
  "aed.cprTimeAfterShockS",
  "monitoring.channel1Default",
  "metronome.metronome",
  "alarms.alarmVolume",
  "simulation.battery1",
  "simulation.battery2",
  "simulation.auxiliaryPower",
  "simulation.selfTestResult",
  "simulation.startMode",
  "simulation.qrsVolumeAtPowerOn",
] as const;

const CONFORMANCE = Object.values(CONFORMANCE_FILES).join("");

function comparePaths(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function sorted(paths: readonly string[]): string[] {
  return [...paths].sort(comparePaths);
}

function conformanceRow(id: string): string | undefined {
  return CONFORMANCE.split("\n").find((line) => line.startsWith(`| ${id} |`));
}

describe("MonitorL15 setup field descriptors", () => {
  it("has one descriptor per leaf of the setup profile schema and no extras", () => {
    const described = monitorL15SetupFields.map((field) => field.path);
    expect(sorted(described)).toEqual(sorted(schemaLeafPaths(SetupProfileSchema)));
    expect(new Set(described).size).toBe(described.length);
  });

  it("lists every descriptor requirement in the conformance matrix", () => {
    for (const field of monitorL15SetupFields) {
      expect(conformanceRow(field.requirementId), field.path).toBeDefined();
    }
    expect(conformanceRow("L15-SET-001")).toContain(
      "devices/monitor-l15/src/machine/profile-application.test.ts",
    );
    expect(conformanceRow("L15-PWR-010")).toContain(
      "devices/monitor-l15/src/setup-derived.test.ts",
    );
  });

  it("marks the common fields and applies the immediate fields at once", () => {
    const common = monitorL15SetupFields
      .filter((field) => field.frequency === "common")
      .map((field) => field.path);
    const immediate = monitorL15SetupFields
      .filter((field) => field.applies === "immediately")
      .map((field) => field.path);
    expect(sorted(common)).toEqual(sorted(COMMON_PATHS));
    expect(sorted(immediate)).toEqual(sorted(IMMEDIATE_SETUP_PATHS));
    for (const field of monitorL15SetupFields) {
      expect(field.group).toBe(field.path.split(".")[0]);
    }
  });

  it("reads segmented and select choices from the schema", () => {
    for (const field of monitorL15SetupFields) {
      if (field.control !== "segmented" && field.control !== "select") {
        continue;
      }
      const choices = schemaChoiceValues(SetupProfileSchema, field.path);
      const fieldSchema = schemaAt(SetupProfileSchema, field.path);
      expect(choices.length).toBeGreaterThan(0);
      expect(field.control).toBe(choices.length <= SEGMENTED_CHOICE_LIMIT ? "segmented" : "select");
      for (const choice of choices) {
        expect(fieldSchema?.safeParse(choice).success).toBe(true);
        expect(setupOptionLabelKey(field.path, choice)).toBeTypeOf("string");
      }
      expect(fieldSchema?.safeParse("not-a-choice").success).toBe(false);
    }
  });

  it("uses the special controls for pins, lists, batteries and free values", () => {
    const control = new Map(monitorL15SetupFields.map((field) => [field.path, field.control]));
    expect(control.get("aed.passcode")).toBe("pin");
    expect(control.get("aed.energyProtocolJ")).toBe("energyList");
    expect(control.get("events.eventKeys")).toBe("orderedKeyList");
    expect(control.get("transmission.sites")).toBe("siteList");
    expect(control.get("simulation.battery1")).toBe("battery");
    expect(control.get("alarms.alarmVolume")).toBe("number");
    expect(control.get("general.autoLog")).toBe("toggle");
    expect(control.get("general.deviceId")).toBe("text");
    expect(control.get("metronome.adultNoAirwayRatio")).toBe("text");
    expect(setupOptionLabelKey("general.deviceId", "SIM-0000")).toBeUndefined();
  });

  it("L15-SET-211 describes the start mode as a common segmented simulation field used at the next power-on", () => {
    const descriptor = monitorL15SetupFields.find((field) => field.path === "simulation.startMode");
    expect(descriptor).toMatchObject({
      group: "simulation",
      control: "segmented",
      frequency: "common",
      applies: "nextPowerOn",
      requirementId: "L15-SET-211",
    });
    expect(schemaChoiceValues(SetupProfileSchema, "simulation.startMode")).toEqual([
      "instant",
      "realistic",
    ]);
  });

  it("L15-SET-212 describes the QRS volume at power-on as a common number field of the simulation group used at the next power-on, with a label and a hint in both languages", () => {
    const descriptor = monitorL15SetupFields.find(
      (field) => field.path === "simulation.qrsVolumeAtPowerOn",
    );
    const en = createTranslator({ locale: "en", catalogues });
    const cs = createTranslator({ locale: "cs", catalogues });
    expect(descriptor).toMatchObject({
      group: "simulation",
      control: "number",
      frequency: "common",
      applies: "nextPowerOn",
      requirementId: "L15-SET-212",
      hintKey: "device.monitorL15.setup.hint.simulation.qrsVolumeAtPowerOn",
    });
    expect(en.t("device.monitorL15.setup.field.simulation.qrsVolumeAtPowerOn")).toBe(
      "QRS volume at power-on",
    );
    expect(cs.t("device.monitorL15.setup.field.simulation.qrsVolumeAtPowerOn")).toBe(
      "Hlasitost QRS po zapnutí",
    );
    expect(en.t("device.monitorL15.setup.hint.simulation.qrsVolumeAtPowerOn")).toContain("0 = off");
    expect(cs.t("device.monitorL15.setup.hint.simulation.qrsVolumeAtPowerOn")).toContain(
      "0 = vypnuto",
    );
  });

  it("L15-SET-211 gives the start mode a label, a hint that explains both values and choice labels in Czech and English", () => {
    const descriptor = monitorL15SetupFields.find((field) => field.path === "simulation.startMode");
    const en = createTranslator({ locale: "en", catalogues });
    const cs = createTranslator({ locale: "cs", catalogues });
    expect(descriptor?.hintKey).toBe("device.monitorL15.setup.hint.simulation.startMode");
    expect(cs.t("device.monitorL15.setup.hint.simulation.startMode")).toBe(
      "Okamžitý: po zapnutí je monitor hned připravený, úvodní obrazovka a autotest se přeskočí, zazní jen tón zapnutí. Realistický: celý start (8 s).",
    );
    expect(en.t("device.monitorL15.setup.hint.simulation.startMode")).toContain("Realistic");
    expect(en.t("device.monitorL15.setup.hint.simulation.startMode")).toContain("(8 s)");
    expect(setupOptionLabelKey("simulation.startMode", "instant")).toBe(
      "device.monitorL15.setup.choice.startMode.instant",
    );
    expect(en.t("device.monitorL15.setup.choice.startMode.realistic")).toBe("Realistic");
    expect(cs.t("device.monitorL15.setup.choice.startMode.instant")).toBe("Okamžitý");
  });
});
