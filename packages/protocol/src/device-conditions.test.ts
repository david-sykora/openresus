import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import {
  DEVICE_CONDITION_SCHEMAS,
  DeviceConditionsEnvelopeSchema,
  MonitorL15ConditionsSchema,
  deviceConditionsEnvelope,
} from "./device-conditions.js";
import { MonitorB8ConditionsSchema } from "./devices/monitor-b8/index.js";
import { MonitorC3ConditionsSchema } from "./devices/monitor-c3/index.js";
import { MonitorD3ConditionsSchema } from "./devices/monitor-d3/index.js";
import { MonitorG1ConditionsSchema } from "./devices/monitor-g1/index.js";
import { DeviceIdSchema } from "./identifiers.js";

import type { DeviceConditionsEnvelope, MonitorL15Conditions } from "./device-conditions.js";

const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";
interface ExpectedConditions {
  well1?: number | "absent" | undefined;
  well2?: number | "absent" | undefined;
  auxPower?: boolean | undefined;
  therapyCable?: boolean | undefined;
  nextNibpFailure?: "weakPulse" | "motion" | "timeOut" | "overpressure" | "airLeak" | undefined;
}

const envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-l15", conditions: {} };

describe("MonitorL15ConditionsSchema", () => {
  it("accepts no condition at all (nothing was set)", () => {
    expect(MonitorL15ConditionsSchema.parse({})).toEqual({});
  });

  it("accepts every condition with the value types of the instructor commands", () => {
    const conditions = { well1: 80, well2: "absent", auxPower: false, therapyCable: true };

    expect(MonitorL15ConditionsSchema.parse(conditions)).toEqual(conditions);
  });

  it.each([0, 100, 12.5, "absent"])("accepts the battery level %j", (level) => {
    expect(MonitorL15ConditionsSchema.safeParse({ well1: level, well2: level }).success).toBe(true);
  });

  it.each([
    ["a level below 0", { well1: -1 }],
    ["a level above 100", { well2: 100.5 }],
    ["a level that is text", { well1: "full" }],
    ["null for a well", { well1: null }],
    ["a non-boolean auxPower", { auxPower: 1 }],
    ["a non-boolean therapyCable", { therapyCable: "ok" }],
    ["a well 3", { well3: 50 }],
    ["the command's own name for the cable", { therapyCableConnected: true }],
  ])("rejects %s", (_label, conditions) => {
    expect(MonitorL15ConditionsSchema.safeParse(conditions).success).toBe(false);
  });

  it.each(["weakPulse", "motion", "timeOut", "overpressure", "airLeak"])(
    "accepts the armed NIBP failure %s",
    (nextNibpFailure) => {
      expect(MonitorL15ConditionsSchema.parse({ nextNibpFailure })).toEqual({ nextNibpFailure });
    },
  );

  it.each([null, "", "automatic", "Motion", 1, true])(
    "rejects the armed NIBP failure %j (a cleared failure is absent)",
    (nextNibpFailure) => {
      expect(MonitorL15ConditionsSchema.safeParse({ nextNibpFailure }).success).toBe(false);
    },
  );

  it("infers optional fields", () => {
    expectTypeOf<MonitorL15Conditions>().toEqualTypeOf<ExpectedConditions>();
  });
});

describe("DEVICE_CONDITION_SCHEMAS", () => {
  it("has an entry for every device model", () => {
    expect(Object.keys(DEVICE_CONDITION_SCHEMAS)).toEqual(DeviceIdSchema.options);
  });
});

describe("DeviceConditionsEnvelopeSchema", () => {
  it("accepts the envelope of a MonitorL15", () => {
    const full = { ...envelope, conditions: { well1: 20, therapyCable: false } };

    expect(DeviceConditionsEnvelopeSchema.parse(full)).toEqual(full);
  });

  it.each([
    ["a missing conditions field", { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-l15" }],
    ["an invalid instance id", { ...envelope, deviceInstanceId: "1" }],
    ["an unknown device model", { ...envelope, deviceId: "monitor-x9" }],
    ["invalid conditions", { ...envelope, conditions: { well1: 101 } }],
    ["an unknown field", { ...envelope, extra: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(DeviceConditionsEnvelopeSchema.safeParse(value).success).toBe(false);
  });

  it("deviceConditionsEnvelope builds the envelope of any conditions schema", () => {
    const custom = deviceConditionsEnvelope("monitor-l15", z.strictObject({ flag: z.boolean() }));

    expect(custom.safeParse({ ...envelope, conditions: { flag: true } }).success).toBe(true);
    expect(custom.safeParse(envelope).success).toBe(false);
  });

  it("infers the envelope with its conditions", () => {
    expectTypeOf<DeviceConditionsEnvelope["deviceId"]>().toEqualTypeOf<
      "monitor-l15" | "monitor-c3" | "monitor-b8" | "monitor-d3" | "monitor-g1"
    >();
  });
});

describe("MonitorC3ConditionsSchema", () => {
  const c3Envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-c3", conditions: {} };

  it("CP-01 has a conditions schema and an envelope for monitor-c3", () => {
    expect(DEVICE_CONDITION_SCHEMAS["monitor-c3"]).toBe(MonitorC3ConditionsSchema);
    expect(DeviceConditionsEnvelopeSchema.parse(c3Envelope)).toEqual(c3Envelope);
  });

  it("C3-PWR-055 mains power is one instructor condition, on or off", () => {
    expect(MonitorC3ConditionsSchema.parse({ mains: true })).toEqual({ mains: true });
    expect(MonitorC3ConditionsSchema.parse({ mains: false })).toEqual({ mains: false });
    expect(MonitorC3ConditionsSchema.safeParse({ mains: "on" }).success).toBe(false);
  });

  it("C3-PWR-040 the instructor sets slot 1, 2 and 3 to a charge or absent", () => {
    expect(MonitorC3ConditionsSchema.parse({ slot1: 0, slot2: "absent", slot3: 100 })).toEqual({
      slot1: 0,
      slot2: "absent",
      slot3: 100,
    });
  });

  it("CP-04 accepts no condition at all (nothing was set)", () => {
    expect(MonitorC3ConditionsSchema.parse({})).toEqual({});
  });

  it("CP-04 accepts slot1 to slot3, mains, the therapy cable and the next NIBP failure", () => {
    const all = {
      slot1: 0,
      slot2: "absent",
      slot3: 100,
      mains: true,
      therapyCable: false,
      nextNibpFailure: "overpressure",
    };
    expect(MonitorC3ConditionsSchema.parse(all)).toEqual(all);
  });

  it.each([-1, 100.5, "full", null])("CP-04 rejects %j as the level of a slot", (level) => {
    for (const slot of ["slot1", "slot2", "slot3"]) {
      expect(MonitorC3ConditionsSchema.safeParse({ [slot]: level }).success).toBe(false);
    }
  });

  it("CP-04 rejects the MonitorL15 field names and unknown fields", () => {
    for (const field of ["well1", "well2", "auxPower", "slot4", "extra"]) {
      expect(MonitorC3ConditionsSchema.safeParse({ [field]: 1 }).success, field).toBe(false);
    }
  });

  it("CP-04 rejects an unknown NIBP failure", () => {
    expect(MonitorC3ConditionsSchema.safeParse({ nextNibpFailure: "cuffOff" }).success).toBe(false);
  });
});

describe("MonitorB8ConditionsSchema", () => {
  const b8Envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-b8", conditions: {} };

  it("PR-07 has a conditions schema and an envelope for monitor-b8", () => {
    expect(DEVICE_CONDITION_SCHEMAS["monitor-b8"]).toBe(MonitorB8ConditionsSchema);
    expect(DeviceConditionsEnvelopeSchema.parse(b8Envelope)).toEqual(b8Envelope);
  });

  it("PR-07 mains is one instructor condition, on or off", () => {
    expect(MonitorB8ConditionsSchema.parse({ mains: true })).toEqual({ mains: true });
    expect(MonitorB8ConditionsSchema.parse({ mains: false })).toEqual({ mains: false });
    expect(MonitorB8ConditionsSchema.safeParse({ mains: "on" }).success).toBe(false);
  });

  it.each(["weakPulse", "motion", "timeOut", "overpressure", "airLeak"] as const)(
    "PR-07 accepts the next NIBP failure %s",
    (nextNibpFailure) => {
      expect(MonitorB8ConditionsSchema.parse({ nextNibpFailure })).toEqual({ nextNibpFailure });
    },
  );

  it("PR-07 rejects an unknown NIBP failure", () => {
    expect(MonitorB8ConditionsSchema.safeParse({ nextNibpFailure: "cuffOff" }).success).toBe(false);
  });

  it("PR-07 has no battery and no therapy cable: those fields are rejected", () => {
    for (const field of ["slot1", "well1", "auxPower", "therapyCable", "extra"]) {
      expect(MonitorB8ConditionsSchema.safeParse({ [field]: true }).success, field).toBe(false);
    }
  });
});

describe("MonitorD3ConditionsSchema", () => {
  const d3Envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-d3", conditions: {} };

  it("PR-07 has a conditions schema and an envelope for monitor-d3", () => {
    expect(DEVICE_CONDITION_SCHEMAS["monitor-d3"]).toBe(MonitorD3ConditionsSchema);
    expect(DeviceConditionsEnvelopeSchema.parse(d3Envelope)).toEqual(d3Envelope);
    expect(
      DeviceConditionsEnvelopeSchema.safeParse({ ...d3Envelope, conditions: { well1: 5 } }).success,
    ).toBe(false);
  });

  it("PR-07 accepts all four conditions and none", () => {
    const all = { slot1: 40, mains: true, therapyCable: false, nextNibpFailure: "timeOut" };
    expect(MonitorD3ConditionsSchema.parse({})).toEqual({});
    expect(MonitorD3ConditionsSchema.parse(all)).toEqual(all);
  });

  it.each([0, 100, "absent"])("PR-07 accepts the battery slot content %j", (slot1) => {
    expect(MonitorD3ConditionsSchema.parse({ slot1 })).toEqual({ slot1 });
  });

  it.each([-1, 101, "empty", null])("PR-07 rejects the battery slot content %j", (slot1) => {
    expect(MonitorD3ConditionsSchema.safeParse({ slot1 }).success).toBe(false);
  });

  it("PR-07 has one battery slot only and rejects unknown conditions", () => {
    expect(MonitorD3ConditionsSchema.safeParse({ slot2: 50 }).success).toBe(false);
    expect(MonitorD3ConditionsSchema.safeParse({ auxPower: true }).success).toBe(false);
    expect(MonitorD3ConditionsSchema.safeParse({ mains: "on" }).success).toBe(false);
    expect(MonitorD3ConditionsSchema.safeParse({ nextNibpFailure: "cuffOff" }).success).toBe(false);
  });
});

describe("MonitorG1ConditionsSchema", () => {
  const g1Envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-g1", conditions: {} };

  it("G1-PLT-050 has a conditions schema and an envelope for monitor-g1", () => {
    expect(DEVICE_CONDITION_SCHEMAS["monitor-g1"]).toBe(MonitorG1ConditionsSchema);
    expect(DeviceConditionsEnvelopeSchema.parse(g1Envelope)).toEqual(g1Envelope);
  });

  it("G1-PLT-050 the only condition is the armed NIBP failure, present or absent", () => {
    expect(MonitorG1ConditionsSchema.parse({})).toEqual({});
    expect(MonitorG1ConditionsSchema.parse({ nextNibpFailure: "timeOut" })).toEqual({
      nextNibpFailure: "timeOut",
    });
    expect(Object.keys(MonitorG1ConditionsSchema.shape)).toEqual(["nextNibpFailure"]);
  });

  it.each([
    ["a battery slot", { slot1: 40 }],
    ["mains", { mains: true }],
    ["auxiliary power", { auxPower: true }],
    ["the therapy cable", { therapyCable: false }],
    ["an unknown failure kind", { nextNibpFailure: "cuffOff" }],
  ])("G1-PWR-003 refuses %s as a condition of MonitorG1", (_label, conditions) => {
    expect(MonitorG1ConditionsSchema.safeParse(conditions).success).toBe(false);
    expect(DeviceConditionsEnvelopeSchema.safeParse({ ...g1Envelope, conditions }).success).toBe(
      false,
    );
  });
});
