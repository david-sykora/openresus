import { describe, expect, it } from "vitest";

import { schemaLeafPaths } from "@openresus/device-sdk";
import { setupProfileSchemaOf } from "@openresus/protocol";

import { defaultMonitorDeviceId } from "../control-panel/preparation/default-monitor-model.js";
import { createTestDevice } from "../device-host/device.test-support.js";
import {
  deviceRegistry,
  devLayoutEntries,
  findDevLayoutEntry,
  findDeviceDefinition,
  findSetupForm,
} from "./registry.js";

describe("device registry", () => {
  it("lists MonitorL15 with its layout and front image URL", () => {
    const entry = devLayoutEntries.find((candidate) => candidate.id === "monitor-l15");
    expect(entry?.layout.elements["display_area"]?.id).toBe("display_area");
    expect(entry?.imageUrl).toMatch(/\.svg$/);
  });

  it("finds an entry by device ID", () => {
    expect(findDevLayoutEntry("monitor-l15")?.id).toBe("monitor-l15");
  });

  it("returns undefined for an unknown device ID", () => {
    expect(findDevLayoutEntry("nope")).toBeUndefined();
    expect(findDevLayoutEntry("")).toBeUndefined();
    expect(findDevLayoutEntry("MONITOR-L15")).toBeUndefined();
  });

  it("exports a device registry, which may be empty until the device is registered", () => {
    expect(Array.isArray(deviceRegistry)).toBe(true);
    expect(findDeviceDefinition("monitor-l15", [])).toBeUndefined();
  });

  it("finds a device definition by its manifest ID", () => {
    const { definition } = createTestDevice();
    expect(findDeviceDefinition("monitor-l15", [definition])).toBe(definition);
    expect(findDeviceDefinition("MONITOR-L15", [definition])).toBeUndefined();
    expect(findDeviceDefinition("", [definition])).toBeUndefined();
  });

  it("keeps the layout entries of the developer page next to the registry", () => {
    expect(devLayoutEntries.map((entry) => entry.id)).toContain("monitor-l15");
  });

  it("exposes a descriptor for every leaf of the setup profile schema of MonitorL15", () => {
    const form = findSetupForm("monitor-l15");
    const schema = setupProfileSchemaOf("monitor-l15");
    expect(form?.deviceId).toBe("monitor-l15");
    expect(schema).toBeDefined();
    const leaves = schema === undefined ? [] : [...schemaLeafPaths(schema)];
    expect(form?.fields.map((field) => field.path).sort()).toEqual(leaves);
    expect(form?.derivedValues.map((value) => value.id)).toEqual(["startMode"]);
  });

  it("exposes the label lookups of MonitorL15", () => {
    const labels = findSetupForm("monitor-l15")?.labels;
    expect(labels?.group("manual")).toBe("device.monitorL15.setup.group.manual");
    expect(labels?.derivedResult("startMode", "aed")).toBe("device.monitorL15.setup.derived.aed");
    expect(labels?.option("manual.manualAccess", "manualDirect")).toBe(
      "device.monitorL15.setup.choice.manualAccess.manualDirect",
    );
  });

  it("returns no settings form for an unknown model and none without labels", () => {
    expect(findSetupForm("nope")).toBeUndefined();
    const { definition } = createTestDevice();
    expect(findSetupForm("monitor-l15", [definition])?.labels).toBeUndefined();
    expect(findSetupForm("monitor-l15", [definition])?.fields).toEqual(definition.setupFields);
  });

  it("registers MonitorC3, MonitorB8, MonitorD3 and MonitorG1 after MonitorL15, so MonitorL15 stays the default monitor", () => {
    expect(deviceRegistry.map((definition) => definition.manifest.id)).toEqual([
      "monitor-l15",
      "monitor-c3",
      "monitor-b8",
      "monitor-d3",
      "monitor-g1",
    ]);
    expect(findDeviceDefinition("monitor-c3")?.manifest.titleKey).toBe("device.monitorC3.name");
    expect(defaultMonitorDeviceId(deviceRegistry)).toBe("monitor-l15");
  });

  it("lists MonitorC3 with its layout, front image URL and monitor_area as the screen", () => {
    const entry = devLayoutEntries.find((candidate) => candidate.id === "monitor-c3");
    expect(entry?.screenElementId).toBe("monitor_area");
    expect(entry?.layout.elements[entry.screenElementId]?.id).toBe("monitor_area");
    expect(entry?.layout.elements["display_area"]).toBeUndefined();
    expect(entry?.imageUrl).toMatch(/\.svg$/);
    expect(entry?.screenSurface).toEqual({ width: 640, height: 480 });
    expect(findDevLayoutEntry("monitor-c3")?.id).toBe("monitor-c3");
  });

  it("keeps display_area as the screen of MonitorL15", () => {
    const entry = findDevLayoutEntry("monitor-l15");
    expect(entry?.screenElementId).toBe("display_area");
    expect(entry?.screenSurface).toEqual({ width: 640, height: 480 });
  });

  it("exposes a descriptor for every leaf of the setup profile schema of MonitorC3", () => {
    const form = findSetupForm("monitor-c3");
    const schema = setupProfileSchemaOf("monitor-c3");
    expect(form?.deviceId).toBe("monitor-c3");
    expect(schema).toBeDefined();
    const leaves = schema === undefined ? [] : [...schemaLeafPaths(schema)];
    expect(leaves.length).toBe(75);
    expect(form?.fields.map((field) => field.path).sort()).toEqual(leaves);
    expect(form?.derivedValues).toEqual([]);
  });

  it("exposes the label lookups of MonitorC3", () => {
    const labels = findSetupForm("monitor-c3")?.labels;
    expect(labels?.group("ecg")).toBe("device.monitorC3.setup.group.ecg");
    expect(labels?.option("metronome.autostartManual", "adult30to2")).toBe(
      "device.monitorC3.setup.choice.metronomeMode.adult30to2",
    );
  });
});

describe("device registry: MonitorB8", () => {
  it("registers MonitorB8 as the third monitor with its title key", () => {
    const definition = findDeviceDefinition("monitor-b8");
    expect(definition?.manifest.kind).toBe("monitor");
    expect(definition?.manifest.titleKey).toBe("device.monitorB8.name");
    expect(deviceRegistry).toHaveLength(5);
  });

  it("B8-CTL-012 lists MonitorB8 with display_area as the screen and the surface 1280 x 1024", () => {
    const entry = findDevLayoutEntry("monitor-b8");
    expect(entry?.screenElementId).toBe("display_area");
    expect(entry?.layout.elements["display_area"]?.id).toBe("display_area");
    expect(entry?.imageUrl).toMatch(/svg/);
    expect(entry?.screenSurface).toEqual({ width: 1280, height: 1024 });
    expect(devLayoutEntries.map((candidate) => candidate.id)).toEqual([
      "monitor-l15",
      "monitor-c3",
      "monitor-b8",
      "monitor-d3",
    ]);
  });

  it("gives each entry its own surface object: the two older models keep 640 x 480", () => {
    const surfaces = devLayoutEntries.map((entry) => entry.screenSurface);
    expect(surfaces).toEqual([
      { width: 640, height: 480 },
      { width: 640, height: 480 },
      { width: 1280, height: 1024 },
      { width: 800, height: 480 },
    ]);
    expect(new Set(surfaces).size).toBe(4);
  });

  it("exposes a descriptor for every leaf of the setup profile schema of MonitorB8", () => {
    const form = findSetupForm("monitor-b8");
    const schema = setupProfileSchemaOf("monitor-b8");
    expect(form?.deviceId).toBe("monitor-b8");
    expect(schema).toBeDefined();
    const leaves = schema === undefined ? [] : [...schemaLeafPaths(schema)];
    expect(leaves.length).toBe(84);
    expect(form?.fields.map((field) => field.path).sort()).toEqual(leaves);
    expect(form?.derivedValues).toEqual([]);
  });

  it("exposes the label lookups of MonitorB8", () => {
    const labels = findSetupForm("monitor-b8")?.labels;
    expect(labels?.group("alarms")).toBe("device.monitorB8.setup.group.alarms");
    expect(labels?.option("nibp.displayFormat", "sysDiaMean")).toBe(
      "device.monitorB8.setup.choice.displayFormat.sysDiaMean",
    );
  });
});

describe("device registry: MonitorD3", () => {
  it("registers MonitorD3 as the fourth monitor with its title key", () => {
    const definition = findDeviceDefinition("monitor-d3");
    expect(definition?.manifest.kind).toBe("monitor");
    expect(definition?.manifest.titleKey).toBe("device.monitorD3.name");
    expect(deviceRegistry.map((candidate) => candidate.manifest.id).at(-2)).toBe("monitor-d3");
  });

  it("D3-CTL-012 lists MonitorD3 with screen as the screen element and the surface 800 x 480", () => {
    const entry = findDevLayoutEntry("monitor-d3");
    expect(entry?.screenElementId).toBe("screen");
    expect(entry?.layout.elements["screen"]?.id).toBe("screen");
    expect(entry?.layout.elements["display_area"]).toBeUndefined();
    expect(entry?.imageUrl).toMatch(/svg/);
    expect(entry?.screenSurface).toEqual({ width: 800, height: 480 });
    expect(entry?.screenFit).toBe("fill");
  });

  it("D3-CTL-012 only MonitorD3 names screenFit fill; the other three entries keep the default", () => {
    expect(
      devLayoutEntries.map((candidate) => [candidate.id, candidate.screenFit] as const),
    ).toEqual([
      ["monitor-l15", undefined],
      ["monitor-c3", undefined],
      ["monitor-b8", undefined],
      ["monitor-d3", "fill"],
    ]);
  });

  it("exposes a descriptor for every leaf of the setup profile schema of MonitorD3", () => {
    const form = findSetupForm("monitor-d3");
    const schema = setupProfileSchemaOf("monitor-d3");
    expect(form?.deviceId).toBe("monitor-d3");
    expect(schema).toBeDefined();
    const leaves = schema === undefined ? [] : [...schemaLeafPaths(schema)];
    expect(leaves.length).toBe(142);
    expect(form?.fields.map((field) => field.path).sort()).toEqual(leaves);
    expect(form?.derivedValues).toEqual([]);
  });

  it("exposes the label lookups of MonitorD3", () => {
    const labels = findSetupForm("monitor-d3")?.labels;
    expect(labels?.group("alarms")).toBe("device.monitorD3.setup.groups.alarms");
    expect(labels?.option("pacer.defaultMode", "demand")).toBe(
      "device.monitorD3.setup.choices.pacerMode.demand",
    );
  });
});

describe("device registry: MonitorG1", () => {
  it("G1-PLT-061 registers MonitorG1 as the fifth model, after MonitorD3, with its title key and the kind monitor", () => {
    const definition = findDeviceDefinition("monitor-g1");
    expect(deviceRegistry).toHaveLength(5);
    expect(deviceRegistry.map((candidate) => candidate.manifest.id).at(-1)).toBe("monitor-g1");
    expect(definition?.manifest.kind).toBe("monitor");
    expect(definition?.manifest.titleKey).toBe("device.monitorG1.name");
    expect(definition?.manifest.portraitStage).toEqual({ width: 390, height: 844 });
  });

  it("G1-STG-001 MonitorG1 has no entry on the layout developer page, which keeps the four models with art", () => {
    expect(findDevLayoutEntry("monitor-g1")).toBeUndefined();
    expect(devLayoutEntries.map((entry) => entry.id)).toEqual([
      "monitor-l15",
      "monitor-c3",
      "monitor-b8",
      "monitor-d3",
    ]);
  });

  it("G1-SET-003 the model has no setup field and an empty settings form, and the default monitor stays MonitorL15", () => {
    const form = findSetupForm("monitor-g1");
    expect(form?.deviceId).toBe("monitor-g1");
    expect(form?.fields).toEqual([]);
    expect(form?.derivedValues).toEqual([]);
    expect(form?.labels).toBeUndefined();
    expect(defaultMonitorDeviceId(deviceRegistry)).toBe("monitor-l15");
  });
});
