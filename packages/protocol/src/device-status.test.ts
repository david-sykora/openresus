import { describe, expect, expectTypeOf, it } from "vitest";
import { z } from "zod";

import {
  DEVICE_STATUS_SCHEMAS,
  DeviceStatusEnvelopeSchema,
  MonitorL15BatteriesSchema,
  MonitorL15BatterySchema,
  MonitorL15ModeSchema,
  MonitorL15NibpStatusSchema,
  MonitorL15PacerStatusSchema,
  MonitorL15StatusSchema,
  NibpIntervalMinSchema,
  deviceStatusEnvelope,
} from "./device-status.js";
import { MonitorB8StatusSchema } from "./devices/monitor-b8/index.js";
import { MonitorC3StatusSchema } from "./devices/monitor-c3/index.js";
import { D3_ENERGIES_J, MonitorD3StatusSchema } from "./devices/monitor-d3/index.js";
import { NIBP_INTERVALS_MIN } from "./devices/monitor-l15/setup-values.js";
import { DeviceIdSchema } from "./identifiers.js";

import type { DeviceStatusEnvelope, MonitorL15Status } from "./device-status.js";

/** The model tag of an envelope. */
interface DeviceIdTag<TDeviceId extends string> {
  readonly deviceId: TDeviceId;
}

const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";
const PACER = { on: true, rateBpm: 70, currentMa: 80, mode: "demand", paused: false };
const NIBP = { measuring: false, intervalMin: 5 };
const envelope = {
  deviceInstanceId: INSTANCE_ID,
  deviceId: "monitor-l15",
  status: { powered: true, setupProfileId: "factory" },
};

describe("MonitorL15StatusSchema", () => {
  it("requires the id of the active setup profile", () => {
    expect(MonitorL15StatusSchema.parse({ powered: false, setupProfileId: "factory" })).toEqual({
      powered: false,
      setupProfileId: "factory",
    });
  });

  it.each([
    {},
    { powered: false },
    { powered: "yes", setupProfileId: "factory" },
    { powered: null, setupProfileId: "factory" },
    { powered: true, setupProfileId: "factory", mode: "standby" },
    { powered: true, setupProfileId: "factory", mode: null },
    { powered: true, setupProfileId: "factory", extra: 1 },
    { powered: true, setupProfileId: "factory", batteries: { well1: { kind: "absent" } } },
    { powered: true, setupProfileId: "factory", selectedEnergyJ: 1 },
    { powered: true, setupProfileId: "factory", shockCount: 1000 },
  ])("rejects %j", (status) => {
    expect(MonitorL15StatusSchema.safeParse(status).success).toBe(false);
  });

  it("accepts the mode and the battery wells next to the powered flag", () => {
    const status = {
      powered: true,
      setupProfileId: "factory",
      mode: "aed",
      batteries: { well1: { kind: "charged", chargePercent: 80 }, well2: { kind: "absent" } },
    };

    expect(MonitorL15StatusSchema.parse(status)).toEqual(status);
  });

  it("accepts a pending profile, the selected energy and the shock count", () => {
    const status = {
      powered: true,
      setupProfileId: "factory",
      pendingSetupProfileId: "aed-training",
      mode: "manual",
      selectedEnergyJ: 200,
      shockCount: 3,
    };

    expect(MonitorL15StatusSchema.parse(status)).toEqual(status);
  });

  it("accepts a status without syncOn, pacer and nibp (the device is off, or an old producer)", () => {
    const status = { powered: false, setupProfileId: "factory" };

    expect(MonitorL15StatusSchema.parse(status)).toEqual(status);
  });

  it("accepts syncOn, the pacer and NIBP of a powered device", () => {
    const status = {
      powered: true,
      setupProfileId: "factory",
      syncOn: true,
      pacer: { on: true, rateBpm: 70, currentMa: 80, mode: "demand", paused: false },
      nibp: { measuring: true, intervalMin: 5 },
    };

    expect(MonitorL15StatusSchema.parse(status)).toEqual(status);
  });

  it.each([
    ["syncOn that is not a boolean", { syncOn: 1 }],
    ["syncOn null", { syncOn: null }],
    ["a pacer without paused", { pacer: { on: true, rateBpm: 70, currentMa: 80, mode: "demand" } }],
    ["an unknown pacer field", { pacer: { ...PACER, extra: 1 } }],
    ["a pacer mode that is unknown", { pacer: { ...PACER, mode: "fixed" } }],
    ["a pacer rate of 39", { pacer: { ...PACER, rateBpm: 39 } }],
    ["a pacer rate of 171", { pacer: { ...PACER, rateBpm: 171 } }],
    ["a fractional pacer rate", { pacer: { ...PACER, rateBpm: 70.5 } }],
    ["a pacer current of -1", { pacer: { ...PACER, currentMa: -1 } }],
    ["a pacer current of 201", { pacer: { ...PACER, currentMa: 201 } }],
    ["nibp without measuring", { nibp: { intervalMin: 5 } }],
    ["nibp without intervalMin", { nibp: { measuring: false } }],
    ["an unknown nibp field", { nibp: { ...NIBP, extra: 1 } }],
    ["an interval of 0", { nibp: { ...NIBP, intervalMin: 0 } }],
    ["an interval of 4", { nibp: { ...NIBP, intervalMin: 4 } }],
    ["an interval of 61", { nibp: { ...NIBP, intervalMin: 61 } }],
    ["an interval that is text", { nibp: { ...NIBP, intervalMin: "5" } }],
    ["the interval Off as text", { nibp: { ...NIBP, intervalMin: "off" } }],
  ])("rejects %s", (_label, fields) => {
    expect(
      MonitorL15StatusSchema.safeParse({ powered: true, setupProfileId: "factory", ...fields })
        .success,
    ).toBe(false);
  });

  it.each([40, 170])("accepts the pacer rate boundary %d", (rateBpm) => {
    expect(MonitorL15PacerStatusSchema.safeParse({ ...PACER, rateBpm }).success).toBe(true);
  });

  it.each([0, 200])("accepts the pacer current boundary %d", (currentMa) => {
    expect(MonitorL15PacerStatusSchema.safeParse({ ...PACER, currentMa }).success).toBe(true);
  });

  it.each([...NIBP_INTERVALS_MIN, null])(
    "accepts the NIBP interval %j (null is Off)",
    (intervalMin) => {
      expect(MonitorL15NibpStatusSchema.parse({ measuring: false, intervalMin })).toEqual({
        measuring: false,
        intervalMin,
      });
      expect(NibpIntervalMinSchema.safeParse(intervalMin).success).toBe(true);
    },
  );

  it("MonitorL15Status is inferred from the schema", () => {
    expectTypeOf<MonitorL15Status["powered"]>().toEqualTypeOf<boolean>();
  });
});

describe("MonitorL15ModeSchema", () => {
  it.each(["manual", "aed", "advisory", "archives"])("accepts the mode %s", (mode) => {
    expect(MonitorL15ModeSchema.parse(mode)).toBe(mode);
  });

  it.each(["", "off", "Manual", "sync", 1, null, undefined])("rejects the mode %j", (mode) => {
    expect(MonitorL15ModeSchema.safeParse(mode).success).toBe(false);
  });
});

describe("MonitorL15BatterySchema", () => {
  it.each([0, 5, 15, 100])("accepts a charged battery with %s percent", (chargePercent) => {
    const battery = { kind: "charged", chargePercent };

    expect(MonitorL15BatterySchema.parse(battery)).toEqual(battery);
  });

  it.each(["unrecognised", "faulty", "absent"])("accepts a %s battery", (kind) => {
    expect(MonitorL15BatterySchema.parse({ kind })).toEqual({ kind });
  });

  it.each([
    ["a charge below 0", { kind: "charged", chargePercent: -1 }],
    ["a charge above 100", { kind: "charged", chargePercent: 101 }],
    ["a charged battery without a charge", { kind: "charged" }],
    ["a charge on a faulty battery", { kind: "faulty", chargePercent: 5 }],
    ["an unknown kind", { kind: "empty" }],
    ["a missing kind", {}],
  ])("rejects %s", (_label, battery) => {
    expect(MonitorL15BatterySchema.safeParse(battery).success).toBe(false);
  });
});

describe("MonitorL15BatteriesSchema", () => {
  it("needs both wells and rejects other fields", () => {
    const wells = { well1: { kind: "absent" }, well2: { kind: "faulty" } };

    expect(MonitorL15BatteriesSchema.safeParse(wells).success).toBe(true);
    expect(MonitorL15BatteriesSchema.safeParse({ well1: wells.well1 }).success).toBe(false);
    expect(MonitorL15BatteriesSchema.safeParse({ ...wells, well3: wells.well1 }).success).toBe(
      false,
    );
  });
});

describe("DEVICE_STATUS_SCHEMAS", () => {
  it("has a status schema for every device id", () => {
    expect(Object.keys(DEVICE_STATUS_SCHEMAS).sort()).toEqual([...DeviceIdSchema.options].sort());
  });

  it("maps monitor-l15 to the MonitorL15 status schema", () => {
    expect(DEVICE_STATUS_SCHEMAS["monitor-l15"]).toBe(MonitorL15StatusSchema);
  });
});

describe("DeviceStatusEnvelopeSchema", () => {
  it("round-trips a MonitorL15 status", () => {
    expect(DeviceStatusEnvelopeSchema.parse(envelope)).toEqual(envelope);
  });

  it("has an envelope for every device id", () => {
    const ids = DeviceStatusEnvelopeSchema.options.map((option) => option.shape.deviceId.value);

    expect(ids.sort()).toEqual([...DeviceIdSchema.options].sort());
  });

  it.each([
    ["a status of the wrong shape", { ...envelope, status: { powered: "yes" } }],
    ["a missing status", { ...envelope, status: undefined }],
    ["an unknown status field", { ...envelope, status: { powered: true, extra: 1 } }],
    ["an unknown device", { ...envelope, deviceId: "monitor-x9" }],
    ["a missing device", { ...envelope, deviceId: undefined }],
    ["an invalid device instance", { ...envelope, deviceInstanceId: "1" }],
    ["a missing device instance", { ...envelope, deviceInstanceId: undefined }],
    ["an extra key", { ...envelope, extra: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(DeviceStatusEnvelopeSchema.safeParse(value).success).toBe(false);
  });

  it("DeviceStatusEnvelope has the status of the device", () => {
    const parsed: DeviceStatusEnvelope = DeviceStatusEnvelopeSchema.parse(envelope);

    expect(parsed.status.powered).toBe(true);
    expectTypeOf<
      Extract<DeviceStatusEnvelope, DeviceIdTag<"monitor-l15">>["status"]
    >().toEqualTypeOf<MonitorL15Status>();
  });
});

describe("deviceStatusEnvelope", () => {
  it("validates the status with the schema it is given", () => {
    const schema = deviceStatusEnvelope("monitor-l15", z.strictObject({ level: z.int() }));

    expect(schema.safeParse({ ...envelope, status: { level: 1 } }).success).toBe(true);
    expect(schema.safeParse(envelope).success).toBe(false);
  });
});

const C3_STATUS = {
  powered: true,
  setupProfileId: "factory",
  batteries: { slot1: 100, slot2: 55.5, slot3: "absent" },
  mains: false,
};
const C3_PACER = {
  on: true,
  rateBpm: 150,
  currentMa: 70,
  mode: "demand",
  overdrive: false,
  paused: false,
};

function c3Accepts(patch: Record<string, unknown>): boolean {
  return MonitorC3StatusSchema.safeParse({ ...C3_STATUS, ...patch }).success;
}

describe("MonitorC3StatusSchema", () => {
  it("CP-01 has a status schema and an envelope for monitor-c3", () => {
    expect(DEVICE_STATUS_SCHEMAS["monitor-c3"]).toBe(MonitorC3StatusSchema);
    const c3Envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-c3", status: C3_STATUS };
    expect(DeviceStatusEnvelopeSchema.parse(c3Envelope)).toEqual(c3Envelope);
    expect(
      DeviceStatusEnvelopeSchema.safeParse({ ...c3Envelope, status: envelope.status }).success,
    ).toBe(false);
  });

  it("CP-03 requires powered, the profile, the three battery slots and mains, also while off", () => {
    const off = {
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: 0, slot2: 0, slot3: 0 },
      mains: true,
    };
    expect(MonitorC3StatusSchema.parse(off)).toEqual(off);
    for (const field of ["powered", "setupProfileId", "batteries", "mains"]) {
      expect(c3Accepts({ [field]: undefined }), field).toBe(false);
    }
  });

  it("C3-PWR-065 publishes powered, the three battery slots and mains at all times, the rest only while powered", () => {
    const off = MonitorC3StatusSchema.parse({
      powered: false,
      setupProfileId: "factory",
      batteries: { slot1: 10, slot2: "absent", slot3: 100 },
      mains: true,
    });

    expect(Object.keys(off).sort()).toEqual(["batteries", "mains", "powered", "setupProfileId"]);
    expect(c3Accepts({ powered: false, mode: "manual", sync: "async" })).toBe(true);
  });

  it("C3-PWR-040 holds three battery slots, each 0 to 100 percent or absent", () => {
    expect(Object.keys(MonitorC3StatusSchema.shape.batteries.shape)).toEqual([
      "slot1",
      "slot2",
      "slot3",
    ]);
    expect(c3Accepts({ batteries: { slot1: 0, slot2: 100, slot3: "absent" } })).toBe(true);
    expect(c3Accepts({ batteries: { slot1: 101, slot2: 100, slot3: "absent" } })).toBe(false);
  });

  it("CP-03 accepts a full status of a powered device", () => {
    const full = {
      ...C3_STATUS,
      pendingSetupProfileId: "als-training",
      mode: "pacer",
      selectedEnergyJ: 200,
      shockCount: 999,
      sync: "autoSync",
      pacer: { ...C3_PACER, pauseKind: "stopped", paused: true },
      nibp: { measuring: true, intervalMin: 60 },
    };
    expect(MonitorC3StatusSchema.parse(full)).toEqual(full);
  });

  it.each(["monitoring", "aed", "manual", "pacer"])("CP-03 accepts the mode %s", (mode) => {
    expect(c3Accepts({ mode })).toBe(true);
  });

  it.each(["advisory", "archives", "", 1, null])("CP-03 rejects the mode %j", (mode) => {
    expect(c3Accepts({ mode })).toBe(false);
  });

  it.each([
    ["slot1", 0],
    ["slot2", 100],
    ["slot3", "absent"],
  ])("CP-03 accepts %s holding %j", (slot, level) => {
    expect(c3Accepts({ batteries: { ...C3_STATUS.batteries, [slot]: level } })).toBe(true);
  });

  it.each([-1, 100.1, "charged", null])("CP-03 rejects a battery slot holding %j", (level) => {
    expect(c3Accepts({ batteries: { ...C3_STATUS.batteries, slot2: level } })).toBe(false);
  });

  it("CP-03 rejects a missing, a fourth and a MonitorL15 battery slot", () => {
    expect(c3Accepts({ batteries: { slot1: 1, slot2: 1 } })).toBe(false);
    expect(c3Accepts({ batteries: { ...C3_STATUS.batteries, slot4: 1 } })).toBe(false);
    expect(c3Accepts({ batteries: { well1: { kind: "absent" }, well2: { kind: "absent" } } })).toBe(
      false,
    );
  });

  it.each([2, 3, 4, 5, 10, 15, 200])(
    "CP-03 accepts the selected energy %s J",
    (selectedEnergyJ) => {
      expect(c3Accepts({ selectedEnergyJ })).toBe(true);
    },
  );

  it.each([1, 201, 360, 2.5, 0])("CP-03 rejects the selected energy %s J", (selectedEnergyJ) => {
    expect(c3Accepts({ selectedEnergyJ })).toBe(false);
  });

  it.each([0, 999])("CP-03 accepts the shock count %s", (shockCount) => {
    expect(c3Accepts({ shockCount })).toBe(true);
  });

  it.each([-1, 1000])("CP-03 rejects the shock count %s", (shockCount) => {
    expect(c3Accepts({ shockCount })).toBe(false);
  });

  it.each(["async", "sync", "autoSync"])("CP-03 accepts the sync %s", (sync) => {
    expect(c3Accepts({ sync })).toBe(true);
  });

  it.each([true, false, "Sync", "auto"])("CP-03 rejects the sync %j", (sync) => {
    expect(c3Accepts({ sync })).toBe(false);
  });

  it.each([30, 300])("CP-03 accepts the pacer rate %s", (rateBpm) => {
    expect(c3Accepts({ pacer: { ...C3_PACER, rateBpm } })).toBe(true);
  });

  it.each([29, 301, 60.5])("CP-03 rejects the pacer rate %s", (rateBpm) => {
    expect(c3Accepts({ pacer: { ...C3_PACER, rateBpm } })).toBe(false);
  });

  it.each([0, 150])("CP-03 accepts the pacer current %s mA", (currentMa) => {
    expect(c3Accepts({ pacer: { ...C3_PACER, currentMa } })).toBe(true);
  });

  it.each([-1, 151, 200])("CP-03 rejects the pacer current %s mA", (currentMa) => {
    expect(c3Accepts({ pacer: { ...C3_PACER, currentMa } })).toBe(false);
  });

  it.each(["fix", "demand"])("CP-03 accepts the pacer mode %s", (mode) => {
    expect(c3Accepts({ pacer: { ...C3_PACER, mode } })).toBe(true);
  });

  it("CP-03 rejects the MonitorL15 pacer mode, a missing overdrive and an unknown pause kind", () => {
    expect(c3Accepts({ pacer: { ...C3_PACER, mode: "nonDemand" } })).toBe(false);
    expect(c3Accepts({ pacer: { ...C3_PACER, overdrive: undefined } })).toBe(false);
    expect(c3Accepts({ pacer: { ...C3_PACER, paused: true, pauseKind: "halved" } })).toBe(false);
  });

  it.each([1, 2, 3, 5, 10, 15, 30, 60, null])(
    "CP-03 accepts the NIBP interval %s",
    (intervalMin) => {
      expect(c3Accepts({ nibp: { measuring: false, intervalMin } })).toBe(true);
    },
  );

  it.each([0, 4, 20, 61, "off"])("CP-03 rejects the NIBP interval %s", (intervalMin) => {
    expect(c3Accepts({ nibp: { measuring: false, intervalMin } })).toBe(false);
  });

  it("CP-03 rejects the MonitorL15 fields and unknown fields", () => {
    expect(c3Accepts({ syncOn: true })).toBe(false);
    expect(c3Accepts({ extra: 1 })).toBe(false);
  });
});

const B8_STATUS = { powered: false, setupProfileId: "factory", mains: true };

function b8Accepts(patch: Record<string, unknown>): boolean {
  return MonitorB8StatusSchema.safeParse({ ...B8_STATUS, ...patch }).success;
}

describe("MonitorB8StatusSchema", () => {
  it("PR-05 has a status schema and an envelope for monitor-b8", () => {
    expect(DEVICE_STATUS_SCHEMAS["monitor-b8"]).toBe(MonitorB8StatusSchema);
    const b8Envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-b8", status: B8_STATUS };
    expect(DeviceStatusEnvelopeSchema.parse(b8Envelope)).toEqual(b8Envelope);
    expect(
      DeviceStatusEnvelopeSchema.safeParse({ ...b8Envelope, status: envelope.status }).success,
    ).toBe(false);
  });

  it("PR-05 requires powered, the profile and mains, also while off (B8-PWR-047)", () => {
    expect(MonitorB8StatusSchema.parse(B8_STATUS)).toEqual(B8_STATUS);
    for (const field of ["powered", "setupProfileId", "mains"]) {
      expect(b8Accepts({ [field]: undefined }), field).toBe(false);
    }
  });

  it("PR-05 accepts the pending profile and NIBP while powered", () => {
    const full = {
      ...B8_STATUS,
      powered: true,
      pendingSetupProfileId: "alarm-training",
      nibp: { measuring: true, intervalMin: 2.5 },
    };
    expect(MonitorB8StatusSchema.parse(full)).toEqual(full);
  });

  it.each([1, 2, 2.5, 3, 4, 5, 10, 15, 20, 30, 60, 120, 240, null])(
    "PR-05 accepts the NIBP cycle time %j (B8-SET-120) or none",
    (intervalMin) => {
      expect(b8Accepts({ nibp: { measuring: false, intervalMin } })).toBe(true);
    },
  );

  it.each([0, 6, 2.4, 241, "5", undefined])(
    "PR-05 rejects the NIBP cycle time %j",
    (intervalMin) => {
      expect(b8Accepts({ nibp: { measuring: false, intervalMin } })).toBe(false);
    },
  );

  it("PR-05 has no battery, energy, shock, sync, pacer or mode field", () => {
    for (const field of ["batteries", "selectedEnergyJ", "shockCount", "sync", "pacer", "mode"]) {
      expect(b8Accepts({ [field]: 1 }), field).toBe(false);
    }
  });
});

const D3_STATUS = {
  powered: false,
  setupProfileId: "factory",
  batteries: { slot1: 100 },
  mains: false,
};

const D3_PACER = {
  on: true,
  rateBpm: 70,
  currentMa: 30,
  mode: "demand",
  paused: false,
};

const D3_POWERED = {
  ...D3_STATUS,
  powered: true,
  pendingSetupProfileId: "aed-training",
  mode: "pacer",
  selectedEnergyJ: 200,
  shockCount: 3,
  sync: { on: true },
  pacer: { ...D3_PACER, paused: true, pauseKind: "quarterRate" },
  nibp: { measuring: true, intervalMin: 2.5 },
};

function d3Accepts(patch: Record<string, unknown>): boolean {
  return MonitorD3StatusSchema.safeParse({ ...D3_STATUS, ...patch }).success;
}

describe("MonitorD3StatusSchema", () => {
  it("PR-05 has a status schema and an envelope for monitor-d3", () => {
    expect(DEVICE_STATUS_SCHEMAS["monitor-d3"]).toBe(MonitorD3StatusSchema);
    const d3Envelope = { deviceInstanceId: INSTANCE_ID, deviceId: "monitor-d3", status: D3_STATUS };
    expect(DeviceStatusEnvelopeSchema.parse(d3Envelope)).toEqual(d3Envelope);
    expect(
      DeviceStatusEnvelopeSchema.safeParse({ ...d3Envelope, status: envelope.status }).success,
    ).toBe(false);
  });

  it("PR-05 requires powered, the profile, the battery and mains, also while off", () => {
    expect(MonitorD3StatusSchema.parse(D3_STATUS)).toEqual(D3_STATUS);
    for (const field of ["powered", "setupProfileId", "batteries", "mains"]) {
      expect(d3Accepts({ [field]: undefined }), field).toBe(false);
    }
  });

  it("PR-05 accepts every optional field of a powered status", () => {
    expect(MonitorD3StatusSchema.parse(D3_POWERED)).toEqual(D3_POWERED);
  });

  it.each(["monitor", "manual", "pacer", "aed"])("PR-05 accepts the mode %s", (mode) => {
    expect(d3Accepts({ powered: true, mode })).toBe(true);
  });

  it.each(["monitoring", "advisory", "archives", "", 1])("PR-05 rejects the mode %j", (mode) => {
    expect(d3Accepts({ powered: true, mode })).toBe(false);
  });

  it.each([0, 100, 50.5, "absent"])("PR-05 accepts the battery slot content %j", (slot1) => {
    expect(d3Accepts({ batteries: { slot1 } })).toBe(true);
  });

  it.each([-1, 101, "empty", null])("PR-05 rejects the battery slot content %j", (slot1) => {
    expect(d3Accepts({ batteries: { slot1 } })).toBe(false);
  });

  it("PR-05 has one battery slot only", () => {
    expect(d3Accepts({ batteries: { slot1: 1, slot2: 1 } })).toBe(false);
    expect(d3Accepts({ batteries: {} })).toBe(false);
  });

  it.each(D3_ENERGIES_J)("PR-05 accepts the selected energy %s J", (selectedEnergyJ) => {
    expect(d3Accepts({ selectedEnergyJ })).toBe(true);
  });

  it.each([0, 11, 361, 1.5, "200"])("PR-05 rejects the selected energy %j", (selectedEnergyJ) => {
    expect(d3Accepts({ selectedEnergyJ })).toBe(false);
  });

  it.each([0, 999])("PR-05 accepts the shock count %s", (shockCount) => {
    expect(d3Accepts({ shockCount })).toBe(true);
  });

  it.each([-1, 1000, 1.5])("PR-05 rejects the shock count %s", (shockCount) => {
    expect(d3Accepts({ shockCount })).toBe(false);
  });

  it("PR-05 sync is an object with a boolean on and nothing else", () => {
    expect(d3Accepts({ sync: { on: false } })).toBe(true);
    expect(d3Accepts({ sync: { on: "yes" } })).toBe(false);
    expect(d3Accepts({ sync: "sync" })).toBe(false);
    expect(d3Accepts({ sync: { on: true, mode: "sync" } })).toBe(false);
  });

  it.each([30, 210])("PR-05 accepts the pacer rate %s", (rateBpm) => {
    expect(d3Accepts({ pacer: { ...D3_PACER, rateBpm } })).toBe(true);
  });

  it.each([29, 211, 215, 60.5])("PR-05 rejects the pacer rate %s", (rateBpm) => {
    expect(d3Accepts({ pacer: { ...D3_PACER, rateBpm } })).toBe(false);
  });

  it.each([0, 200])("PR-05 accepts the pacer current %s mA", (currentMa) => {
    expect(d3Accepts({ pacer: { ...D3_PACER, currentMa } })).toBe(true);
  });

  it.each([-1, 201])("PR-05 rejects the pacer current %s mA", (currentMa) => {
    expect(d3Accepts({ pacer: { ...D3_PACER, currentMa } })).toBe(false);
  });

  it.each(["demand", "fixed"])("PR-05 accepts the pacer mode %s", (mode) => {
    expect(d3Accepts({ pacer: { ...D3_PACER, mode } })).toBe(true);
  });

  it("PR-05 rejects the other pacer modes, an overdrive field and an unknown pause kind", () => {
    expect(d3Accepts({ pacer: { ...D3_PACER, mode: "fix" } })).toBe(false);
    expect(d3Accepts({ pacer: { ...D3_PACER, mode: "nonDemand" } })).toBe(false);
    expect(d3Accepts({ pacer: { ...D3_PACER, overdrive: false } })).toBe(false);
    expect(d3Accepts({ pacer: { ...D3_PACER, paused: true, pauseKind: "stopped" } })).toBe(false);
  });

  it.each([1, 2, 2.5, 3, 5, 10, 15, 20, 30, 60, 90, 120, 180, 240, 480, null])(
    "PR-05 accepts the NIBP interval %j (D3-SET-140) or none",
    (intervalMin) => {
      expect(d3Accepts({ nibp: { measuring: false, intervalMin } })).toBe(true);
    },
  );

  it.each([0, 4, 2.4, 481, "manual", "5", undefined])(
    "PR-05 rejects the NIBP interval %j",
    (intervalMin) => {
      expect(d3Accepts({ nibp: { measuring: false, intervalMin } })).toBe(false);
    },
  );

  it("PR-05 rejects an unknown field and the fields of the other models", () => {
    expect(d3Accepts({ extra: 1 })).toBe(false);
    expect(d3Accepts({ syncOn: true })).toBe(false);
    expect(d3Accepts({ temperature: 1 })).toBe(false);
  });
});
