import { describe, expect, expectTypeOf, it } from "vitest";

import {
  AnyDeviceCommandSchema,
  DEVICE_COMMAND_SCHEMAS,
  deviceCommandSchemaOf,
} from "./device-command.js";
import {
  DeviceBatteryPayloadSchema,
  DeviceFailNibpNowPayloadSchema,
  DeviceSetAuxPowerPayloadSchema,
  DeviceSetNextNibpFailurePayloadSchema,
  DeviceSetTherapyCablePayloadSchema,
  MonitorB8ConditionCommandSchema,
  MonitorC3ConditionCommandSchema,
  MonitorD3ConditionCommandSchema,
  MonitorL15ConditionCommandSchema,
  monitorB8AlarmTrainingProfile,
  monitorB8FactoryProfile,
  monitorC3AlsTrainingProfile,
  monitorC3FactoryProfile,
  monitorD3AedTrainingProfile,
  monitorD3FactoryProfile,
  monitorL15AedTrainingProfile,
  monitorL15FactoryProfile,
} from "./devices/index.js";
import { deviceCommandInputs } from "./fixtures.test-support.js";
import { DeviceIdSchema } from "./identifiers.js";

import type { DeviceCommand, DeviceCommandType } from "./device-command.js";

const DeviceCommandSchema = DEVICE_COMMAND_SCHEMAS["monitor-l15"];

const COMMAND_TYPES = [
  "setBattery",
  "setAuxPower",
  "setTherapyCable",
  "setNextAnalysisOverride",
  "setNextNibpFailure",
  "failNibpNow",
  "applySetupProfile",
] as const;

function ok(value: unknown): boolean {
  return DeviceCommandSchema.safeParse(value).success;
}

describe("DeviceCommandSchema", () => {
  it("MonitorL15 has the five condition commands, failNibpNow and applySetupProfile, and a fixture for each", () => {
    const types = DeviceCommandSchema.options.map((option) => option.shape.type.value);

    expect(types).toEqual(COMMAND_TYPES);
    expect(deviceCommandInputs().map((command) => command.type)).toEqual(COMMAND_TYPES);
    expectTypeOf<DeviceCommandType>().toEqualTypeOf<(typeof COMMAND_TYPES)[number]>();
  });

  it.each(deviceCommandInputs().map((command) => [command.type, command] as const))(
    "round-trips the %s device command",
    (_type, command) => {
      const parsed = DeviceCommandSchema.parse(command);

      expect(parsed).toEqual(command);
      expect(DeviceCommandSchema.parse(JSON.parse(JSON.stringify(parsed)) as unknown)).toEqual(
        parsed,
      );
    },
  );

  it.each(deviceCommandInputs().map((command) => [command.type, command] as const))(
    "rejects the %s device command with an extra key",
    (_type, command) => {
      expect(ok({ ...command, extra: 1 })).toBe(false);
    },
  );

  it.each(deviceCommandInputs().map((command) => [command.type, command] as const))(
    "rejects the %s device command with a device instance (it is addressed by the socket)",
    (_type, command) => {
      expect(ok({ ...command, deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001" })).toBe(
        false,
      );
    },
  );

  it.each([
    ["an unknown type", { type: "setBatery", well: 1, levelPercent: 5 }],
    ["a missing type", { well: 1, levelPercent: 5 }],
    ["an instructor command type", { type: "endSession" }],
    ["a device action type", { type: "powerChanged", on: true, at: 1 }],
    ["a type of the wrong case", { type: "SetAuxPower", on: true }],
    ["fields of another command", { type: "setAuxPower", connected: true }],
    ["a non-object", "setAuxPower"],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(ok(value)).toBe(false);
  });

  it("narrows on type", () => {
    const parsed: DeviceCommand = DeviceCommandSchema.parse({ type: "setAuxPower", on: true });

    expect(parsed.type === "setAuxPower" ? parsed.on : undefined).toBe(true);
  });
});

describe("setBattery device command", () => {
  const battery = { type: "setBattery", well: 1, levelPercent: 50 };

  it("accepts wells 1 and 2 with the levels 0, 100 and fractions", () => {
    for (const well of [1, 2]) {
      for (const levelPercent of [0, 37.5, 100]) {
        expect(ok({ ...battery, well, levelPercent })).toBe(true);
        expect(DeviceBatteryPayloadSchema.safeParse({ well, levelPercent }).success).toBe(true);
      }
    }
  });

  it("accepts an absent battery", () => {
    expect(ok({ ...battery, levelPercent: "absent" })).toBe(true);
  });

  it.each([
    ["well 0", { well: 0 }],
    ["well 3", { well: 3 }],
    ["a string well", { well: "1" }],
    ["a missing well", { well: undefined }],
    ["a level below 0", { levelPercent: -1 }],
    ["a level above 100", { levelPercent: 101 }],
    ["a level of null", { levelPercent: null }],
    ["a missing level", { levelPercent: undefined }],
    ["another word than absent", { levelPercent: "empty" }],
  ])("rejects %s", (_label, override) => {
    expect(ok({ ...battery, ...override })).toBe(false);
  });
});

describe("setAuxPower and setTherapyCable device commands", () => {
  it("setAuxPower needs a boolean", () => {
    expect(ok({ type: "setAuxPower", on: false })).toBe(true);
    expect(DeviceSetAuxPowerPayloadSchema.safeParse({ on: true }).success).toBe(true);
    expect(ok({ type: "setAuxPower" })).toBe(false);
    expect(ok({ type: "setAuxPower", on: "yes" })).toBe(false);
  });

  it("setTherapyCable needs a boolean", () => {
    expect(ok({ type: "setTherapyCable", connected: true })).toBe(true);
    expect(DeviceSetTherapyCablePayloadSchema.safeParse({ connected: false }).success).toBe(true);
    expect(ok({ type: "setTherapyCable" })).toBe(false);
    expect(ok({ type: "setTherapyCable", connected: 0 })).toBe(false);
  });
});

describe("setNextAnalysisOverride device command", () => {
  it.each(["shock", "noShock", "auto"])("accepts %s", (decision) => {
    expect(ok({ type: "setNextAnalysisOverride", decision })).toBe(true);
  });

  it.each(["no-shock", "", "SHOCK", null, undefined])("rejects %j", (decision) => {
    expect(ok({ type: "setNextAnalysisOverride", decision })).toBe(false);
  });
});

describe("NIBP failure device commands", () => {
  const KINDS = ["weakPulse", "motion", "timeOut", "overpressure", "airLeak"];

  it.each(KINDS)("setNextNibpFailure and failNibpNow accept the kind %s", (kind) => {
    expect(ok({ type: "setNextNibpFailure", kind })).toBe(true);
    expect(ok({ type: "failNibpNow", kind })).toBe(true);
    expect(DeviceSetNextNibpFailurePayloadSchema.safeParse({ kind }).success).toBe(true);
    expect(DeviceFailNibpNowPayloadSchema.safeParse({ kind }).success).toBe(true);
  });

  it("setNextNibpFailure accepts null (clear) and refuses a missing kind", () => {
    expect(ok({ type: "setNextNibpFailure", kind: null })).toBe(true);
    expect(ok({ type: "setNextNibpFailure" })).toBe(false);
    expect(ok({ type: "setNextNibpFailure", kind: undefined })).toBe(false);
  });

  it("failNibpNow refuses null and a missing kind", () => {
    expect(ok({ type: "failNibpNow", kind: null })).toBe(false);
    expect(ok({ type: "failNibpNow" })).toBe(false);
  });

  it.each(["setNextNibpFailure", "failNibpNow"])("%s refuses an unknown kind", (type) => {
    for (const kind of ["automatic", "Motion", "air-leak", "", 3]) {
      expect(ok({ type, kind })).toBe(false);
    }
  });

  it("only setNextNibpFailure is a condition command (replayed on join)", () => {
    expect(
      MonitorL15ConditionCommandSchema.safeParse({ type: "setNextNibpFailure", kind: "motion" })
        .success,
    ).toBe(true);
    expect(
      MonitorL15ConditionCommandSchema.safeParse({ type: "setNextNibpFailure", kind: null })
        .success,
    ).toBe(true);
    expect(
      MonitorL15ConditionCommandSchema.safeParse({ type: "failNibpNow", kind: "motion" }).success,
    ).toBe(false);
  });
});

describe("the device command registry", () => {
  it("has a command schema for every device model", () => {
    for (const deviceId of DeviceIdSchema.options) {
      expect(deviceCommandSchemaOf(deviceId)).toBeDefined();
    }
    expect(deviceCommandSchemaOf("monitor-l15")).toBe(DeviceCommandSchema);
  });

  it("has no schema for an unknown device model", () => {
    expect(deviceCommandSchemaOf("unknown-model")).toBeUndefined();
  });

  it("the any-model schema accepts the commands of MonitorL15 and nothing else", () => {
    for (const command of deviceCommandInputs()) {
      expect(AnyDeviceCommandSchema.safeParse(command).success).toBe(true);
    }
    expect(AnyDeviceCommandSchema.safeParse({ type: "endSession" }).success).toBe(false);
  });

  it("the condition commands are the five commands without failNibpNow and applySetupProfile", () => {
    const types = MonitorL15ConditionCommandSchema.options.map((option) => option.shape.type.value);
    expect(types).toEqual(COMMAND_TYPES.slice(0, 5));
    expect(
      MonitorL15ConditionCommandSchema.safeParse(
        deviceCommandInputs().find((command) => command.type === "applySetupProfile"),
      ).success,
    ).toBe(false);
  });
});

describe("the applySetupProfile device command", () => {
  const command = { type: "applySetupProfile", profileId: "aed-training" } as const;

  it("carries the id and the values of a profile", () => {
    const parsed = DeviceCommandSchema.parse({
      ...command,
      profile: monitorL15AedTrainingProfile,
    });
    expect(parsed).toEqual({ ...command, profile: monitorL15AedTrainingProfile });
    expect(parsed.type === "applySetupProfile" ? parsed.profile.manual.manualAccess : "").toBe(
      "aedConfirmOnce",
    );
  });

  it("rejects a profile without values and values without a profile id", () => {
    expect(ok(command)).toBe(false);
    expect(ok({ type: "applySetupProfile", profile: monitorL15FactoryProfile })).toBe(false);
  });

  it("rejects a camelCase profile id and an empty one", () => {
    expect(ok({ ...command, profileId: "aedTraining", profile: monitorL15FactoryProfile })).toBe(
      false,
    );
    expect(ok({ ...command, profileId: "", profile: monitorL15FactoryProfile })).toBe(false);
  });

  it("validates the values with the MonitorL15 setup profile schema", () => {
    const alarms = { ...monitorL15FactoryProfile.alarms, alarmVolume: 11 };
    const result = DeviceCommandSchema.safeParse({
      ...command,
      profile: { ...monitorL15FactoryProfile, alarms },
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      "profile.alarms.alarmVolume",
    ]);
  });

  it("rejects a profile with an unknown group", () => {
    expect(ok({ ...command, profile: { ...monitorL15FactoryProfile, extra: {} } })).toBe(false);
  });
});

describe("the device commands of MonitorC3", () => {
  const C3Schema = DEVICE_COMMAND_SCHEMAS["monitor-c3"];

  function c3Ok(value: unknown): boolean {
    return C3Schema.safeParse(value).success;
  }

  it("CP-05 has the condition commands, the override, failNibpNow and applySetupProfile", () => {
    const types = C3Schema.options.map((option) => option.shape.type.value);

    expect(types).toEqual(COMMAND_TYPES);
    expect(deviceCommandSchemaOf("monitor-c3")).toBe(C3Schema);
  });

  it("CP-05 the condition commands are the five commands without failNibpNow and applySetupProfile", () => {
    const types = MonitorC3ConditionCommandSchema.options.map((option) => option.shape.type.value);
    expect(types).toEqual(COMMAND_TYPES.slice(0, 5));
  });

  it.each([1, 2, 3])("CP-04 setBattery accepts the slot %s of MonitorC3", (well) => {
    expect(c3Ok({ type: "setBattery", well, levelPercent: 50 })).toBe(true);
  });

  it.each([0, 4, "1", 1.5])("CP-04 setBattery rejects the slot %j of MonitorC3", (well) => {
    expect(c3Ok({ type: "setBattery", well, levelPercent: 50 })).toBe(false);
  });

  it("CP-04 the MonitorL15 device command keeps well 1 or 2, also though the instructor may name 3", () => {
    expect(ok({ type: "setBattery", well: 3, levelPercent: 50 })).toBe(false);
    expect(ok({ type: "setBattery", well: 2, levelPercent: 50 })).toBe(true);
  });

  it("CP-05 setBattery accepts an absent battery and rejects other levels", () => {
    expect(c3Ok({ type: "setBattery", well: 3, levelPercent: "absent" })).toBe(true);
    expect(c3Ok({ type: "setBattery", well: 3, levelPercent: 101 })).toBe(false);
    expect(c3Ok({ type: "setBattery", well: 3, levelPercent: -1 })).toBe(false);
  });

  it("CP-05 carries the mains, therapy cable, override and NIBP failure commands", () => {
    expect(c3Ok({ type: "setAuxPower", on: false })).toBe(true);
    expect(c3Ok({ type: "setTherapyCable", connected: false })).toBe(true);
    expect(c3Ok({ type: "setNextAnalysisOverride", decision: "noShock" })).toBe(true);
    expect(c3Ok({ type: "setNextAnalysisOverride", decision: "force" })).toBe(false);
    expect(c3Ok({ type: "setNextNibpFailure", kind: null })).toBe(true);
    expect(c3Ok({ type: "failNibpNow", kind: "motion" })).toBe(true);
    expect(c3Ok({ type: "failNibpNow", kind: null })).toBe(false);
  });

  it("CP-05 applySetupProfile carries a MonitorC3 profile and rejects a MonitorL15 one", () => {
    const command = { type: "applySetupProfile", profileId: "als-training" } as const;

    expect(c3Ok({ ...command, profile: monitorC3AlsTrainingProfile })).toBe(true);
    expect(c3Ok({ ...command, profile: monitorL15FactoryProfile })).toBe(false);
    expect(ok({ ...command, profile: monitorC3FactoryProfile })).toBe(false);
  });

  it("CP-05 rejects the command of a MonitorL15 and fields of another command", () => {
    expect(c3Ok({ type: "setBattery", well: 1, levelPercent: 5, extra: 1 })).toBe(false);
    expect(c3Ok({ type: "setAuxPower", connected: true })).toBe(false);
    expect(c3Ok({ type: "endSession" })).toBe(false);
  });

  it("CP-05 the any-model schema accepts the MonitorC3 well 3", () => {
    expect(
      AnyDeviceCommandSchema.safeParse({ type: "setBattery", well: 3, levelPercent: 10 }).success,
    ).toBe(true);
  });
});

describe("the device commands of MonitorB8", () => {
  const B8Schema = DEVICE_COMMAND_SCHEMAS["monitor-b8"];

  function b8Ok(value: unknown): boolean {
    return B8Schema.safeParse(value).success;
  }

  it("PR-06 has exactly setAuxPower, setNextNibpFailure, failNibpNow and applySetupProfile", () => {
    const types = B8Schema.options.map((option) => option.shape.type.value);

    expect(types).toEqual([
      "setAuxPower",
      "setNextNibpFailure",
      "failNibpNow",
      "applySetupProfile",
    ]);
    expect(deviceCommandSchemaOf("monitor-b8")).toBe(B8Schema);
  });

  it("PR-06 the condition commands are mains and the next NIBP failure", () => {
    const types = MonitorB8ConditionCommandSchema.options.map((option) => option.shape.type.value);
    expect(types).toEqual(["setAuxPower", "setNextNibpFailure"]);
  });

  it("PR-06 carries mains and both NIBP failure commands", () => {
    expect(b8Ok({ type: "setAuxPower", on: false })).toBe(true);
    expect(b8Ok({ type: "setAuxPower", connected: true })).toBe(false);
    expect(b8Ok({ type: "setNextNibpFailure", kind: null })).toBe(true);
    expect(b8Ok({ type: "setNextNibpFailure", kind: "airLeak" })).toBe(true);
    expect(b8Ok({ type: "setNextNibpFailure", kind: "cuffOff" })).toBe(false);
    expect(b8Ok({ type: "failNibpNow", kind: "motion" })).toBe(true);
    expect(b8Ok({ type: "failNibpNow", kind: null })).toBe(false);
  });

  it.each([
    { type: "setBattery", well: 1, levelPercent: 50 },
    { type: "setTherapyCable", connected: false },
    { type: "setNextAnalysisOverride", decision: "noShock" },
  ])("PR-06 refuses the command %j: the model has no such part", (command) => {
    expect(b8Ok(command)).toBe(false);
    expect(AnyDeviceCommandSchema.safeParse(command).success).toBe(true);
  });

  it("PR-06 applySetupProfile carries a MonitorB8 profile and rejects the profiles of the others", () => {
    const command = { type: "applySetupProfile", profileId: "alarm-training" } as const;

    expect(b8Ok({ ...command, profile: monitorB8AlarmTrainingProfile })).toBe(true);
    expect(b8Ok({ ...command, profile: monitorC3FactoryProfile })).toBe(false);
    expect(b8Ok({ ...command, profile: monitorL15FactoryProfile })).toBe(false);
    expect(ok({ ...command, profile: monitorB8FactoryProfile })).toBe(false);
    expect(c3Rejects({ ...command, profile: monitorB8FactoryProfile })).toBe(true);
  });

  it("PR-06 the any-model schema accepts the MonitorB8 commands", () => {
    expect(AnyDeviceCommandSchema.safeParse({ type: "setAuxPower", on: true }).success).toBe(true);
    expect(
      AnyDeviceCommandSchema.safeParse({
        type: "applySetupProfile",
        profileId: "factory",
        profile: monitorB8FactoryProfile,
      }).success,
    ).toBe(true);
  });
});

describe("the device commands of MonitorD3", () => {
  const D3Schema = DEVICE_COMMAND_SCHEMAS["monitor-d3"];

  function d3Ok(value: unknown): boolean {
    return D3Schema.safeParse(value).success;
  }

  it("PR-06 has the seven commands of a monitor with therapy, in the order of MonitorC3", () => {
    const types = D3Schema.options.map((option) => option.shape.type.value);

    expect(types).toEqual(COMMAND_TYPES);
    expect(deviceCommandSchemaOf("monitor-d3")).toBe(D3Schema);
  });

  it("PR-06 the condition commands are battery, mains, pads cable, analysis override and NIBP failure", () => {
    const types = MonitorD3ConditionCommandSchema.options.map((option) => option.shape.type.value);
    expect(types).toEqual([
      "setBattery",
      "setAuxPower",
      "setTherapyCable",
      "setNextAnalysisOverride",
      "setNextNibpFailure",
    ]);
  });

  it("PR-06 carries setBattery with well 1 and a charge or absent", () => {
    expect(d3Ok({ type: "setBattery", well: 1, levelPercent: 0 })).toBe(true);
    expect(d3Ok({ type: "setBattery", well: 1, levelPercent: 100 })).toBe(true);
    expect(d3Ok({ type: "setBattery", well: 1, levelPercent: "absent" })).toBe(true);
    expect(d3Ok({ type: "setBattery", well: 1, levelPercent: 101 })).toBe(false);
    expect(d3Ok({ type: "setBattery", well: 4, levelPercent: 50 })).toBe(false);
  });

  it("PR-06 carries mains, the pads cable, the analysis override and the NIBP commands", () => {
    expect(d3Ok({ type: "setAuxPower", on: true })).toBe(true);
    expect(d3Ok({ type: "setAuxPower", connected: true })).toBe(false);
    expect(d3Ok({ type: "setTherapyCable", connected: false })).toBe(true);
    expect(d3Ok({ type: "setTherapyCable", on: false })).toBe(false);
    expect(d3Ok({ type: "setNextAnalysisOverride", decision: "noShock" })).toBe(true);
    expect(d3Ok({ type: "setNextAnalysisOverride", decision: "maybe" })).toBe(false);
    expect(d3Ok({ type: "setNextNibpFailure", kind: null })).toBe(true);
    expect(d3Ok({ type: "setNextNibpFailure", kind: "weakPulse" })).toBe(true);
    expect(d3Ok({ type: "setNextNibpFailure", kind: "cuffOff" })).toBe(false);
    expect(d3Ok({ type: "failNibpNow", kind: "motion" })).toBe(true);
    expect(d3Ok({ type: "failNibpNow", kind: null })).toBe(false);
  });

  it("PR-06 applySetupProfile carries a MonitorD3 profile and rejects the profiles of the others", () => {
    const command = { type: "applySetupProfile", profileId: "aed-training" } as const;

    expect(d3Ok({ ...command, profile: monitorD3AedTrainingProfile })).toBe(true);
    expect(d3Ok({ ...command, profile: monitorC3FactoryProfile })).toBe(false);
    expect(d3Ok({ ...command, profile: monitorB8FactoryProfile })).toBe(false);
    expect(d3Ok({ ...command, profile: monitorL15FactoryProfile })).toBe(false);
    expect(ok({ ...command, profile: monitorD3FactoryProfile })).toBe(false);
    expect(c3Rejects({ ...command, profile: monitorD3FactoryProfile })).toBe(true);
  });

  it("PR-06 the any-model schema accepts the MonitorD3 profile command", () => {
    expect(
      AnyDeviceCommandSchema.safeParse({
        type: "applySetupProfile",
        profileId: "factory",
        profile: monitorD3FactoryProfile,
      }).success,
    ).toBe(true);
  });
});

function c3Rejects(value: unknown): boolean {
  return !DEVICE_COMMAND_SCHEMAS["monitor-c3"].safeParse(value).success;
}
