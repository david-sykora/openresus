import { describe, expect, it } from "vitest";

import { SetupProfileIdSchema } from "./catalogue-ids.js";
import {
  MONITOR_B8_SETUP_PROFILES,
  MONITOR_D3_SETUP_PROFILES,
  MONITOR_L15_SETUP_PROFILES,
  monitorB8FactoryProfile,
  monitorD3FactoryProfile,
  monitorL15FactoryProfile,
} from "./devices/index.js";
import { DeviceIdSchema } from "./identifiers.js";
import { MessageKeySchema } from "./message-key.js";
import {
  BUILTIN_SETUP_PROFILES,
  FACTORY_SETUP_PROFILE_ID,
  SETUP_PROFILE_SCHEMAS,
  builtinSetupProfilesOf,
  findBuiltinSetupProfile,
  setupProfileSchemaOf,
} from "./setup-profile-registry.js";

describe("the setup profile registries", () => {
  it("has a schema and built-in profiles for every device model", () => {
    for (const deviceId of DeviceIdSchema.options) {
      expect(setupProfileSchemaOf(deviceId)).toBeDefined();
      expect(builtinSetupProfilesOf(deviceId).length).toBeGreaterThan(0);
    }
  });

  it("the lookup returns the schema of the registry", () => {
    expect(setupProfileSchemaOf("monitor-l15")).toBe(SETUP_PROFILE_SCHEMAS["monitor-l15"]);
  });

  it("an unknown device model has no schema and no built-in profile", () => {
    expect(setupProfileSchemaOf("unknown-model")).toBeUndefined();
    expect(builtinSetupProfilesOf("unknown-model")).toEqual([]);
    expect(findBuiltinSetupProfile("unknown-model", FACTORY_SETUP_PROFILE_ID)).toBeUndefined();
  });

  it("every built-in profile passes the schema of its model", () => {
    for (const deviceId of DeviceIdSchema.options) {
      for (const entry of builtinSetupProfilesOf(deviceId)) {
        expect(setupProfileSchemaOf(deviceId)?.safeParse(entry.profile).success).toBe(true);
      }
    }
  });

  it("the schema of a model rejects an unknown field and a missing group", () => {
    const schema = SETUP_PROFILE_SCHEMAS["monitor-l15"];
    expect(schema.safeParse({ ...monitorL15FactoryProfile, extra: 1 }).success).toBe(false);
    const withoutGeneral = Object.fromEntries(
      Object.entries(monitorL15FactoryProfile).filter(([group]) => group !== "general"),
    );
    expect(schema.safeParse(withoutGeneral).success).toBe(false);
  });

  it("lists the built-in profiles of MonitorL15 in a fixed order with kebab-case ids", () => {
    const ids = BUILTIN_SETUP_PROFILES["monitor-l15"].map((entry) => entry.id);
    expect(ids).toEqual(["factory", "aed-training", "aed-passcode", "als-training"]);
    expect(ids.map((id) => SetupProfileIdSchema.safeParse(id).success)).toEqual([
      true,
      true,
      true,
      true,
    ]);
    expect(Object.keys(MONITOR_L15_SETUP_PROFILES)).toEqual(ids);
  });

  it("the factory profile is the first one and has the well known id", () => {
    expect(BUILTIN_SETUP_PROFILES["monitor-l15"][0]?.id).toBe(FACTORY_SETUP_PROFILE_ID);
    expect(FACTORY_SETUP_PROFILE_ID).toBe("factory");
    expect(BUILTIN_SETUP_PROFILES["monitor-l15"][0]?.profile).toBe(monitorL15FactoryProfile);
  });

  it("the old camelCase ids do not pass the id schema", () => {
    for (const old of ["aedTraining", "aedPasscode", "alsTraining"]) {
      expect(SetupProfileIdSchema.safeParse(old).success).toBe(false);
    }
  });

  it("L15-SET-210 names a built-in profile by a message key built from its id", () => {
    const keys = BUILTIN_SETUP_PROFILES["monitor-l15"].map((entry) => entry.nameKey);
    expect(keys).toEqual([
      "controlPanel.setupProfiles.builtin.factory",
      "controlPanel.setupProfiles.builtin.aedTraining",
      "controlPanel.setupProfiles.builtin.aedPasscode",
      "controlPanel.setupProfiles.builtin.alsTraining",
    ]);
    expect(keys.map((key) => MessageKeySchema.safeParse(key).success)).toEqual([
      true,
      true,
      true,
      true,
    ]);
  });

  it("finds a built-in profile by model and id and nothing for an unknown id", () => {
    const aed = SetupProfileIdSchema.parse("aed-training");
    expect(findBuiltinSetupProfile("monitor-l15", aed)?.id).toBe("aed-training");
    expect(findBuiltinSetupProfile("monitor-l15", SetupProfileIdSchema.parse("custom-x"))).toBe(
      undefined,
    );
  });
});

describe("the setup profiles of MonitorB8", () => {
  it("PR-09 B8-SET-004 lists factory, als-training and alarm-training in this order", () => {
    const ids = BUILTIN_SETUP_PROFILES["monitor-b8"].map((entry) => entry.id);
    expect(ids).toEqual(["factory", "als-training", "alarm-training"]);
    expect(Object.keys(MONITOR_B8_SETUP_PROFILES)).toEqual(ids);
    expect(BUILTIN_SETUP_PROFILES["monitor-b8"][0]?.profile).toBe(monitorB8FactoryProfile);
  });

  it("PR-09 B8-SET-041 names the profiles by message keys, alarm-training with the key alarmTraining", () => {
    expect(BUILTIN_SETUP_PROFILES["monitor-b8"].map((entry) => entry.nameKey)).toEqual([
      "controlPanel.setupProfiles.builtin.factory",
      "controlPanel.setupProfiles.builtin.alsTraining",
      "controlPanel.setupProfiles.builtin.alarmTraining",
    ]);
  });

  it("PR-09 finds each built-in profile of MonitorB8 by id", () => {
    for (const id of ["factory", "als-training", "alarm-training"]) {
      expect(findBuiltinSetupProfile("monitor-b8", SetupProfileIdSchema.parse(id))?.id).toBe(id);
    }
    expect(
      findBuiltinSetupProfile("monitor-b8", SetupProfileIdSchema.parse("aed-training")),
    ).toBeUndefined();
  });

  it("PR-09 the schema of MonitorB8 rejects the profile of another model", () => {
    const schema = SETUP_PROFILE_SCHEMAS["monitor-b8"];
    expect(schema.safeParse(monitorL15FactoryProfile).success).toBe(false);
    expect(setupProfileSchemaOf("monitor-b8")).toBe(schema);
  });
});

describe("the setup profiles of MonitorD3", () => {
  it("PR-09 D3-SET-004 lists factory, als-training and aed-training in this order", () => {
    const ids = BUILTIN_SETUP_PROFILES["monitor-d3"].map((entry) => entry.id);
    expect(ids).toEqual(["factory", "als-training", "aed-training"]);
    expect(Object.keys(MONITOR_D3_SETUP_PROFILES)).toEqual(ids);
    expect(BUILTIN_SETUP_PROFILES["monitor-d3"][0]?.profile).toBe(monitorD3FactoryProfile);
  });

  it("PR-09 names the profiles by the message keys the catalogues already have", () => {
    expect(BUILTIN_SETUP_PROFILES["monitor-d3"].map((entry) => entry.nameKey)).toEqual([
      "controlPanel.setupProfiles.builtin.factory",
      "controlPanel.setupProfiles.builtin.alsTraining",
      "controlPanel.setupProfiles.builtin.aedTraining",
    ]);
  });

  it("PR-09 finds each built-in profile of MonitorD3 by id and no other", () => {
    for (const id of ["factory", "als-training", "aed-training"]) {
      expect(findBuiltinSetupProfile("monitor-d3", SetupProfileIdSchema.parse(id))?.id).toBe(id);
    }
    expect(
      findBuiltinSetupProfile("monitor-d3", SetupProfileIdSchema.parse("alarm-training")),
    ).toBeUndefined();
  });

  it("PR-09 the schema of MonitorD3 rejects the profile of another model and the reverse", () => {
    const schema = SETUP_PROFILE_SCHEMAS["monitor-d3"];
    expect(schema.safeParse(monitorL15FactoryProfile).success).toBe(false);
    expect(schema.safeParse(monitorB8FactoryProfile).success).toBe(false);
    expect(SETUP_PROFILE_SCHEMAS["monitor-b8"].safeParse(monitorD3FactoryProfile).success).toBe(
      false,
    );
    expect(setupProfileSchemaOf("monitor-d3")).toBe(schema);
  });
});
