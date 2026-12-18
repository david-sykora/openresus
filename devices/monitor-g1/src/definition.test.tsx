import { describe, expect, it } from "vitest";

import { catalogues, createTranslator } from "@openresus/i18n";
import {
  ALLOWED_DEVICE_ACTIONS,
  DEVICE_STATUS_SCHEMAS,
  DeviceActionSchema,
  MONITOR_G1_SETUP_PROFILES,
  MonitorG1SetupProfileSchema,
  SETUP_PROFILE_SCHEMAS,
  BUILTIN_SETUP_PROFILES,
} from "@openresus/protocol";

import { monitorG1 } from "./definition.js";
import { createTestHost } from "./host.test-support.js";
import { attachedPatient } from "./patient.test-support.js";

describe("MonitorG1 definition", () => {
  it("G1-STG-002 the manifest: id monitor-g1, kind monitor, title key, the landscape stage and the portrait stage", () => {
    const { manifest } = monitorG1;
    expect(manifest.id).toBe("monitor-g1");
    expect(manifest.kind).toBe("monitor");
    expect(manifest.titleKey).toBe("device.monitorG1.name");
    expect(manifest.stage).toEqual({ width: 1280, height: 720 });
    expect(manifest.portraitStage).toEqual({ width: 390, height: 844 });
  });

  it("G1-STG-002 the two stages are 1280 x 720 (landscape) and 390 x 844 (portrait)", () => {
    expect(monitorG1.manifest.stage).toEqual({ width: 1280, height: 720 });
    expect(monitorG1.manifest.portraitStage).toEqual({ width: 390, height: 844 });
  });

  it("G1-SCR-030 the title is MonitorG1 in every locale", () => {
    for (const locale of ["en", "cs", "uk"]) {
      expect(createTranslator({ locale, catalogues }).t("device.monitorG1.name")).toBe("MonitorG1");
    }
  });

  it("G1-PLT-001 the parameters are the vitals of the patient facts the device reads", () => {
    expect(monitorG1.manifest.parameters).toEqual([
      "hr",
      "spo2",
      "etco2",
      "rr",
      "systolic",
      "diastolic",
      "mean",
    ]);
  });

  it("G1-PLT-010 the actions of the manifest are exactly the six of the protocol", () => {
    expect(monitorG1.manifest.actions).toBe(ALLOWED_DEVICE_ACTIONS["monitor-g1"]);
    expect([...monitorG1.manifest.actions].sort()).toEqual([
      "defibrillate",
      "nibpFailed",
      "nibpMeasured",
      "pacingChanged",
      "powerChanged",
      "syncChanged",
    ]);
  });

  it("G1-SET-001 G1-SET-003 the profiles factory and als-training are identical and empty, and the model has no setup field and no derived value", () => {
    expect(Object.keys(monitorG1.setupProfiles)).toEqual(["factory", "als-training"]);
    expect(monitorG1.setupProfiles).toBe(MONITOR_G1_SETUP_PROFILES);
    expect(monitorG1.setupProfiles["factory"]).toEqual({});
    expect(monitorG1.setupProfiles["als-training"]).toEqual({});
    expect(monitorG1.setupProfileSchema).toBe(MonitorG1SetupProfileSchema);
    expect(monitorG1.setupProfileSchema.safeParse({ language: "cs" }).success).toBe(false);
    expect(monitorG1.setupFields).toEqual([]);
    expect(monitorG1.derivedSetupValues).toEqual([]);
    expect(SETUP_PROFILE_SCHEMAS["monitor-g1"]).toBe(MonitorG1SetupProfileSchema);
    expect(BUILTIN_SETUP_PROFILES["monitor-g1"].map((profile) => profile.id)).toEqual([
      "factory",
      "als-training",
    ]);
  });

  it("G1-PLT-060 the model has no 12-lead, battery slot or setup form texts: no ecgLeads, no battery labels, no profile hint", () => {
    expect(monitorG1.ecgLeads).toBeUndefined();
    expect(monitorG1.batterySlotLabelKeys).toBeUndefined();
    expect(monitorG1.profileHintKey).toBeUndefined();
    expect(monitorG1.setupLabels).toBeUndefined();
  });

  it("G1-PWR-001 G1-PLT-030 the definition creates a device that joins as powered and reports a status that satisfies the status schema", () => {
    const host = createTestHost();
    const instance = monitorG1.createDevice(host.context);
    expect(host.actions.map((action) => DeviceActionSchema.parse(action).type)).toEqual([
      "powerChanged",
    ]);
    expect(DEVICE_STATUS_SCHEMAS["monitor-g1"].parse(instance.status())).toMatchObject({
      powered: true,
      setupProfileId: "factory",
    });
    expect(monitorG1.statusSchema.parse(host.statuses[0])).toEqual(instance.status());
    host.setPatient(attachedPatient());
    expect(instance.twelveLead).toBeUndefined();
    instance.dispose();
  });

  it("G1-SET-001 createDevice refuses a setup profile that is not the empty profile of the model", () => {
    const host = createTestHost();
    expect(() => monitorG1.createDevice({ ...host.context, setup: { language: "cs" } })).toThrow();
  });
});
