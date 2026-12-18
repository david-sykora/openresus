import { describe, expect, it } from "vitest";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import {
  CONDITIONS_VIEWS,
  batterySlotOfWell,
  batterySlotsOf,
  conditionsEnvelopeFromView,
  conditionsViewOf,
  emptyConditionsView,
} from "../../conditions-view.js";
import { DEVICE_COMMAND_SCHEMAS, deviceCommandSchemaOf } from "../../device-command.js";
import { DeviceConditionsEnvelopeSchema } from "../../device-conditions.js";
import { DEVICE_STATUS_SCHEMAS, DeviceStatusEnvelopeSchema } from "../../device-status.js";
import { DeviceIdSchema } from "../../identifiers.js";
import { MONITOR_STATUS_VIEWS, monitorStatusViewOf } from "../../monitor-status-view.js";
import {
  BUILTIN_SETUP_PROFILES,
  SETUP_PROFILE_SCHEMAS,
  findBuiltinSetupProfile,
  setupProfileSchemaOf,
} from "../../setup-profile-registry.js";
import {
  monitorB8FactoryProfile,
  monitorD3FactoryProfile,
  monitorL15FactoryProfile,
} from "../index.js";
import {
  ConditionCommandSchema,
  DeviceCommandSchema,
  G1_ENERGIES_J,
  MONITOR_G1_DEFAULT_ENERGY_J,
  MonitorG1StatusSchema,
  SetupProfileSchema,
  alsTrainingProfile,
  factoryProfile,
  monitorG1SetupProfiles,
} from "./index.js";

import type { MonitorConditionsView } from "../../conditions-view.js";
import type { DeviceConditionsEnvelope } from "../../device-conditions.js";
import type { MonitorStatusView } from "../../monitor-status-view.js";

const RAW_INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";

// Branded id, obtained through the schema like the other tests of the package.
const INSTANCE_ID = DeviceConditionsEnvelopeSchema.parse({
  deviceInstanceId: RAW_INSTANCE_ID,
  deviceId: "monitor-g1",
  conditions: {},
}).deviceInstanceId;

const STATUS = {
  powered: true,
  setupProfileId: "factory",
  selectedEnergyJ: 200,
  shockCount: 0,
  sync: { on: false },
  pacer: { on: false, rateBpm: 70, currentMa: 60, mode: "demand", paused: false },
  nibp: { measuring: false },
};

function accepts(patch: Record<string, unknown>): boolean {
  return MonitorG1StatusSchema.safeParse({ ...STATUS, ...patch }).success;
}

function pacerAccepts(patch: Record<string, unknown>): boolean {
  return accepts({ pacer: { ...STATUS.pacer, ...patch } });
}

function viewOf(patch: Record<string, unknown>): MonitorStatusView {
  return monitorStatusViewOf(
    DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-g1",
      status: { ...STATUS, ...patch },
    }),
  );
}

describe("the status of MonitorG1", () => {
  it("G1-PLT-030 has a status schema and an envelope for monitor-g1", () => {
    expect(DEVICE_STATUS_SCHEMAS["monitor-g1"]).toBe(MonitorG1StatusSchema);
    const envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-g1", status: STATUS };
    expect(DeviceStatusEnvelopeSchema.parse(envelope)).toEqual(envelope);
    expect(
      DeviceStatusEnvelopeSchema.safeParse({ ...envelope, deviceId: "monitor-d3" }).success,
    ).toBe(false);
  });

  it("G1-PLT-030 requires every field except the pending profile", () => {
    expect(MonitorG1StatusSchema.parse(STATUS)).toEqual(STATUS);
    for (const field of [
      "powered",
      "setupProfileId",
      "selectedEnergyJ",
      "shockCount",
      "sync",
      "pacer",
      "nibp",
    ]) {
      expect(accepts({ [field]: undefined }), field).toBe(false);
    }
    expect(accepts({ pendingSetupProfileId: "als-training" })).toBe(true);
  });

  it.each(["batteries", "mains", "mode", "knob"])("G1-PLT-030 has no %s field", (field) => {
    expect(accepts({ [field]: field === "mode" ? "manual" : 1 })).toBe(false);
  });

  it.each(G1_ENERGIES_J)("G1-PLT-030 accepts the selected energy %s J", (selectedEnergyJ) => {
    expect(accepts({ selectedEnergyJ })).toBe(true);
  });

  it.each([0, 1, 49, 51, 199, 201, 361, 1.5, "200"])(
    "G1-PLT-030 rejects the selected energy %j",
    (selectedEnergyJ) => {
      expect(accepts({ selectedEnergyJ })).toBe(false);
    },
  );

  it.each([0, 999])("G1-PLT-030 accepts the shock count %s", (shockCount) => {
    expect(accepts({ shockCount })).toBe(true);
  });

  it.each([-1, 1000, 1.5])("G1-PLT-030 rejects the shock count %s", (shockCount) => {
    expect(accepts({ shockCount })).toBe(false);
  });

  it("G1-PLT-030 sync is an object with a boolean on and nothing else", () => {
    expect(accepts({ sync: { on: true } })).toBe(true);
    expect(accepts({ sync: { on: "yes" } })).toBe(false);
    expect(accepts({ sync: { on: true, mode: "sync" } })).toBe(false);
  });

  it.each([30, 180])("G1-PLT-030 accepts the pacer rate %s", (rateBpm) => {
    expect(pacerAccepts({ rateBpm })).toBe(true);
  });

  it.each([29, 181, 210, 60.5])("G1-PLT-030 rejects the pacer rate %s", (rateBpm) => {
    expect(pacerAccepts({ rateBpm })).toBe(false);
  });

  it.each([0, 200])("G1-PLT-030 accepts the pacer current %s mA", (currentMa) => {
    expect(pacerAccepts({ currentMa })).toBe(true);
  });

  it.each([-1, 201, 2.5])("G1-PLT-030 rejects the pacer current %s mA", (currentMa) => {
    expect(pacerAccepts({ currentMa })).toBe(false);
  });

  it("G1-PLT-030 the pacer mode is demand and the pacer is never paused", () => {
    expect(pacerAccepts({ mode: "nonDemand" })).toBe(false);
    expect(pacerAccepts({ mode: "fixed" })).toBe(false);
    expect(pacerAccepts({ paused: true })).toBe(false);
    expect(pacerAccepts({ pauseKind: "quarterRate" })).toBe(false);
    expect(pacerAccepts({ overdrive: false })).toBe(false);
  });

  it("G1-PLT-030 NIBP has the field measuring and no interval", () => {
    expect(accepts({ nibp: { measuring: true } })).toBe(true);
    expect(accepts({ nibp: { measuring: true, intervalMin: null } })).toBe(false);
    expect(accepts({ nibp: {} })).toBe(false);
  });
});

describe("the status view of MonitorG1", () => {
  it("G1-PLT-035 maps a status with the pacer off to the mode manual", () => {
    expect(viewOf({})).toEqual({
      powered: true,
      setupProfileId: "factory",
      mode: { name: "manual", therapyMode: "manual" },
      selectedEnergyJ: 200,
      shockCount: 0,
      sync: { on: false },
      pacer: { on: false, rateBpm: 70, currentMa: 60, demand: true, paused: false },
      nibp: { measuring: false, intervalMin: null },
    });
  });

  it("G1-PLT-035 maps a status with the pacer on to the mode pacer", () => {
    const view = viewOf({
      pacer: { on: true, rateBpm: 90, currentMa: 45, mode: "demand", paused: false },
    });
    expect(view.mode).toEqual({ name: "pacer", therapyMode: "pacer" });
    expect(view.pacer).toEqual({
      on: true,
      rateBpm: 90,
      currentMa: 45,
      demand: true,
      paused: false,
    });
  });

  it("G1-PLT-035 maps energy, shock count, sync, NIBP and the profile one to one", () => {
    const view = viewOf({
      selectedEnergyJ: 360,
      shockCount: 3,
      sync: { on: true },
      nibp: { measuring: true },
      setupProfileId: "als-training",
    });
    expect(view.selectedEnergyJ).toBe(360);
    expect(view.shockCount).toBe(3);
    expect(view.sync).toEqual({ on: true });
    expect(view.nibp).toEqual({ measuring: true, intervalMin: null });
    expect(view.setupProfileId).toBe("als-training");
  });

  it("G1-PLT-035 passes the pending profile on only when the status has one", () => {
    expect(viewOf({}).pendingSetupProfileId).toBeUndefined();
    expect("pendingSetupProfileId" in viewOf({})).toBe(false);
    expect(viewOf({ pendingSetupProfileId: "als-training" }).pendingSetupProfileId).toBe(
      "als-training",
    );
  });

  it("G1-PLT-035 has no batteries and no mains in the view", () => {
    const view = viewOf({});
    expect("batteries" in view).toBe(false);
    expect("mains" in view).toBe(false);
  });

  it("G1-PLT-035 the mapper is registered for monitor-g1", () => {
    expect(typeof MONITOR_STATUS_VIEWS["monitor-g1"]).toBe("function");
  });
});

describe("the commands of MonitorG1", () => {
  const schema = DEVICE_COMMAND_SCHEMAS["monitor-g1"];

  function ok(value: unknown): boolean {
    return schema.safeParse(value).success;
  }

  it("G1-PLT-040 has exactly the three commands, in this order", () => {
    expect(schema.options.map((option) => option.shape.type.value)).toEqual([
      "setNextNibpFailure",
      "failNibpNow",
      "applySetupProfile",
    ]);
    expect(deviceCommandSchemaOf("monitor-g1")).toBe(schema);
    expect(DeviceCommandSchema).toBe(schema);
  });

  it.each([
    { type: "setAuxPower", on: true },
    { type: "setBattery", well: 1, levelPercent: 50 },
    { type: "setTherapyCable", connected: true },
    { type: "setNextAnalysisOverride", decision: "shock" },
  ])("G1-PLT-040 G1-PWR-003 refuses the command $type", (command) => {
    expect(ok(command)).toBe(false);
  });

  it("G1-PLT-041 carries setNextNibpFailure with a kind or null and failNibpNow with a kind", () => {
    expect(ok({ type: "setNextNibpFailure", kind: null })).toBe(true);
    expect(ok({ type: "setNextNibpFailure", kind: "weakPulse" })).toBe(true);
    expect(ok({ type: "setNextNibpFailure", kind: "cuffOff" })).toBe(false);
    expect(ok({ type: "failNibpNow", kind: "motion" })).toBe(true);
    expect(ok({ type: "failNibpNow", kind: null })).toBe(false);
  });

  it("G1-PLT-040 the condition commands are the NIBP failure only", () => {
    expect(ConditionCommandSchema.options.map((option) => option.shape.type.value)).toEqual([
      "setNextNibpFailure",
    ]);
  });

  it("G1-SET-001 applySetupProfile carries the empty MonitorG1 profile and no other model's", () => {
    const command = { type: "applySetupProfile", profileId: "als-training" } as const;
    expect(ok({ ...command, profile: alsTrainingProfile })).toBe(true);
    expect(ok({ ...command, profile: monitorB8FactoryProfile })).toBe(false);
    expect(ok({ ...command, profile: monitorD3FactoryProfile })).toBe(false);
    expect(ok({ ...command, profile: { energyJ: 200 } })).toBe(false);
    expect(
      DEVICE_COMMAND_SCHEMAS["monitor-d3"].safeParse({ ...command, profile: factoryProfile })
        .success,
    ).toBe(false);
  });
});

describe("the setup profiles of MonitorG1", () => {
  it("G1-SET-001 lists factory and als-training in this order", () => {
    const ids = BUILTIN_SETUP_PROFILES["monitor-g1"].map((entry) => entry.id);
    expect(ids).toEqual(["factory", "als-training"]);
    expect(Object.keys(monitorG1SetupProfiles)).toEqual(ids);
    expect(BUILTIN_SETUP_PROFILES["monitor-g1"][0]?.profile).toBe(factoryProfile);
  });

  it("G1-SET-001 names the profiles by the message keys the catalogues already have", () => {
    expect(BUILTIN_SETUP_PROFILES["monitor-g1"].map((entry) => entry.nameKey)).toEqual([
      "controlPanel.setupProfiles.builtin.factory",
      "controlPanel.setupProfiles.builtin.alsTraining",
    ]);
  });

  it("G1-SET-001 the two profiles are identical and empty", () => {
    expect(alsTrainingProfile).toEqual(factoryProfile);
    expect(factoryProfile).toEqual({});
    expect(SetupProfileSchema.parse(alsTrainingProfile)).toEqual({});
  });

  it("G1-SET-001 the schema of a profile is an empty strict object: any field is refused", () => {
    expect(SETUP_PROFILE_SCHEMAS["monitor-g1"]).toBe(SetupProfileSchema);
    expect(setupProfileSchemaOf("monitor-g1")).toBe(SetupProfileSchema);
    expect(SetupProfileSchema.safeParse({ energyJ: 200 }).success).toBe(false);
    expect(SetupProfileSchema.safeParse({ general: {} }).success).toBe(false);
    expect(SetupProfileSchema.safeParse(null).success).toBe(false);
  });

  it("G1-SET-001 finds each built-in profile by id and no other", () => {
    for (const id of ["factory", "als-training"]) {
      expect(findBuiltinSetupProfile("monitor-g1", SetupProfileIdSchema.parse(id))?.id).toBe(id);
    }
    expect(
      findBuiltinSetupProfile("monitor-g1", SetupProfileIdSchema.parse("aed-training")),
    ).toBeUndefined();
  });

  it("G1-SET-001 the other models' profiles do not parse as a MonitorG1 profile", () => {
    const schema = SETUP_PROFILE_SCHEMAS["monitor-g1"];
    expect(schema.safeParse(monitorL15FactoryProfile).success).toBe(false);
    expect(schema.safeParse(monitorB8FactoryProfile).success).toBe(false);
    expect(schema.safeParse(monitorD3FactoryProfile).success).toBe(false);
    expect(SETUP_PROFILE_SCHEMAS["monitor-b8"].safeParse(factoryProfile).success).toBe(false);
  });

  it("G1-SET-002 the fixed default energy is one of the eight energies", () => {
    expect(MONITOR_G1_DEFAULT_ENERGY_J).toBe(200);
    expect(G1_ENERGIES_J).toContain(MONITOR_G1_DEFAULT_ENERGY_J);
  });
});

function envelopeOf(conditions: Record<string, unknown>): DeviceConditionsEnvelope {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: INSTANCE_ID,
    deviceId: "monitor-g1",
    conditions,
  });
}

describe("the conditions view of MonitorG1", () => {
  it("G1-PWR-003 has no battery slot, so well numbers name no slot", () => {
    expect(batterySlotsOf("monitor-g1")).toEqual([]);
    expect(CONDITIONS_VIEWS["monitor-g1"].batterySlots).toEqual([]);
    expect(batterySlotOfWell("monitor-g1", 1)).toBeUndefined();
    expect(emptyConditionsView("monitor-g1")).toEqual({ batteries: [] });
  });

  it("G1-PLT-050 maps no condition and the armed NIBP failure to the view", () => {
    expect(conditionsViewOf(envelopeOf({}))).toEqual({ batteries: [] });
    expect(conditionsViewOf(envelopeOf({ nextNibpFailure: "motion" }))).toEqual({
      batteries: [],
      nextNibpFailure: "motion",
    });
  });

  it("G1-PLT-050 G1-PWR-003 builds the wire conditions without battery, mains and therapy cable", () => {
    const view: MonitorConditionsView = {
      batteries: [{ slot: "slot1", level: 64 }],
      mains: true,
      therapyCable: false,
      nextNibpFailure: "airLeak",
    };
    const envelope = conditionsEnvelopeFromView(INSTANCE_ID, "monitor-g1", view);
    expect(envelope).toEqual({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-g1",
      conditions: { nextNibpFailure: "airLeak" },
    });
    expect(DeviceConditionsEnvelopeSchema.safeParse(envelope).success).toBe(true);
    expect(
      conditionsEnvelopeFromView(INSTANCE_ID, "monitor-g1", { batteries: [] }).conditions,
    ).toEqual({});
  });

  it("every per-model registry has the entry of monitor-g1", () => {
    expect(DeviceIdSchema.options).toContain("monitor-g1");
    for (const registry of [
      DEVICE_STATUS_SCHEMAS,
      DEVICE_COMMAND_SCHEMAS,
      SETUP_PROFILE_SCHEMAS,
      BUILTIN_SETUP_PROFILES,
      MONITOR_STATUS_VIEWS,
      CONDITIONS_VIEWS,
    ]) {
      expect(Object.keys(registry)).toContain("monitor-g1");
    }
  });
});
