import { describe, expect, expectTypeOf, it } from "vitest";

import { DeviceStatusEnvelopeSchema, MonitorL15BatterySchema } from "./device-status.js";
import { DeviceIdSchema } from "./identifiers.js";
import {
  BatteryLevelViewSchema,
  MONITOR_STATUS_VIEWS,
  monitorStatusViewOf,
} from "./monitor-status-view.js";

import type { DeviceId } from "./identifiers.js";
import type {
  MonitorStatusView,
  MonitorStatusViewMapper,
  MonitorStatusViewRegistry,
} from "./monitor-status-view.js";

const INSTANCE_ID = "223e4567-e89b-42d3-a456-426614174001";

function viewOf(status: Record<string, unknown>): MonitorStatusView {
  return monitorStatusViewOf(
    DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-l15",
      status: { setupProfileId: "factory", powered: true, ...status },
    }),
  );
}

describe("monitorStatusViewOf for MonitorL15", () => {
  it("maps a status that only says it is off to powered and the profile", () => {
    expect(viewOf({ powered: false })).toEqual({ powered: false, setupProfileId: "factory" });
  });

  it("keeps the active and the pending setup profile ids", () => {
    expect(viewOf({ pendingSetupProfileId: "aed-training" })).toEqual({
      powered: true,
      setupProfileId: "factory",
      pendingSetupProfileId: "aed-training",
    });
  });

  it.each([
    ["manual", "manual"],
    ["aed", "aed"],
    ["advisory", "aed"],
    ["archives", "other"],
  ] as const)("maps the mode %s to the therapy mode %s", (mode, therapyMode) => {
    expect(viewOf({ mode }).mode).toEqual({ name: mode, therapyMode });
  });

  it("maps energy and shock count one to one, including zero", () => {
    const view = viewOf({ selectedEnergyJ: 200, shockCount: 0 });
    expect(view.selectedEnergyJ).toBe(200);
    expect(view.shockCount).toBe(0);
  });

  it.each([true, false])("maps syncOn %s to sync.on without a sync mode", (syncOn) => {
    expect(viewOf({ syncOn }).sync).toEqual({ on: syncOn });
  });

  it.each([
    ["demand", true],
    ["nonDemand", false],
  ] as const)("maps the pacer mode %s to demand %s", (mode, demand) => {
    const view = viewOf({ pacer: { on: true, rateBpm: 70, currentMa: 80, mode, paused: true } });
    expect(view.pacer).toEqual({ on: true, rateBpm: 70, currentMa: 80, demand, paused: true });
  });

  it("maps the NIBP part, with an interval or off", () => {
    expect(viewOf({ nibp: { measuring: true, intervalMin: 5 } }).nibp).toEqual({
      measuring: true,
      intervalMin: 5,
    });
    expect(viewOf({ nibp: { measuring: false, intervalMin: null } }).nibp).toEqual({
      measuring: false,
      intervalMin: null,
    });
  });

  it("maps the two wells to the slots well1 and well2 in order", () => {
    const view = viewOf({
      batteries: { well1: { kind: "charged", chargePercent: 80 }, well2: { kind: "faulty" } },
    });
    expect(view.batteries).toEqual([
      { slot: "well1", level: { kind: "charged", chargePercent: 80 } },
      { slot: "well2", level: { kind: "faulty" } },
    ]);
  });

  it("leaves out every part the status does not report", () => {
    const view = viewOf({});
    expect(Object.keys(view).sort()).toEqual(["powered", "setupProfileId"]);
  });
});

function viewOfC3(status: Record<string, unknown>): MonitorStatusView {
  return monitorStatusViewOf(
    DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-c3",
      status: { ...C3_OFF, ...status },
    }),
  );
}

const C3_OFF = {
  powered: false,
  setupProfileId: "factory",
  batteries: { slot1: 80, slot2: "absent", slot3: 0 },
  mains: true,
};

const C3_PACER = {
  on: true,
  rateBpm: 120,
  currentMa: 60,
  mode: "demand",
  overdrive: true,
  paused: true,
  pauseKind: "stopped",
};

describe("monitorStatusViewOf for MonitorC3", () => {
  it("CP-03 maps a status that is off to powered, the profile and the three battery slots", () => {
    expect(viewOfC3({})).toEqual({
      powered: false,
      setupProfileId: "factory",
      batteries: [
        { slot: "slot1", level: { kind: "charged", chargePercent: 80 } },
        { slot: "slot2", level: { kind: "absent" } },
        { slot: "slot3", level: { kind: "charged", chargePercent: 0 } },
      ],
      mains: true,
    });
  });

  it.each([true, false])("PR-05 maps the mains of the status %s to the view", (mains) => {
    expect(viewOfC3({ mains }).mains).toBe(mains);
  });

  it.each(["monitoring", "aed", "manual", "pacer"] as const)(
    "CP-03 maps the mode %s to the same therapy mode",
    (mode) => {
      expect(viewOfC3({ powered: true, mode }).mode).toEqual({ name: mode, therapyMode: mode });
    },
  );

  it.each([
    ["async", { on: false }],
    ["sync", { on: true, mode: "sync" }],
    ["autoSync", { on: true, mode: "autoSync" }],
  ] as const)("CP-03 maps the sync %s to the sync view %j", (sync, expected) => {
    expect(viewOfC3({ powered: true, sync }).sync).toEqual(expected);
  });

  it("CP-03 maps the pacer with OVERDRIVE and the stopped pause", () => {
    expect(viewOfC3({ powered: true, pacer: C3_PACER }).pacer).toEqual({
      on: true,
      rateBpm: 120,
      currentMa: 60,
      demand: true,
      overdrive: true,
      paused: true,
      pauseKind: "stopped",
    });
  });

  it("CP-03 maps FIX to demand false and leaves out the pause kind while not paused", () => {
    const pacer = {
      ...C3_PACER,
      mode: "fix",
      overdrive: false,
      paused: false,
      pauseKind: undefined,
    };
    expect(viewOfC3({ powered: true, pacer }).pacer).toEqual({
      on: true,
      rateBpm: 120,
      currentMa: 60,
      demand: false,
      overdrive: false,
      paused: false,
    });
  });

  it("CP-03 maps energy, shock count and NIBP one to one", () => {
    const view = viewOfC3({
      powered: true,
      selectedEnergyJ: 200,
      shockCount: 3,
      nibp: { measuring: true, intervalMin: 1 },
    });
    expect(view.selectedEnergyJ).toBe(200);
    expect(view.shockCount).toBe(3);
    expect(view.nibp).toEqual({ measuring: true, intervalMin: 1 });
  });

  it("CP-03 keeps the pending setup profile", () => {
    expect(viewOfC3({ pendingSetupProfileId: "als-training" }).pendingSetupProfileId).toBe(
      "als-training",
    );
  });
});

function viewOfB8(status: Record<string, unknown>): MonitorStatusView {
  return monitorStatusViewOf(
    DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-b8",
      status: { powered: false, setupProfileId: "factory", mains: true, ...status },
    }),
  );
}

describe("monitorStatusViewOf for MonitorB8", () => {
  it("PR-05 maps a status that is off to powered, the profile and mains, without a mode", () => {
    expect(viewOfB8({})).toEqual({ powered: false, setupProfileId: "factory", mains: true });
  });

  it("PR-05 reports the mode monitoring while powered, in its own and the neutral word", () => {
    expect(viewOfB8({ powered: true }).mode).toEqual({
      name: "monitoring",
      therapyMode: "monitoring",
    });
  });

  it("PR-05 maps mains at all times, also while off and with mains lost", () => {
    expect(viewOfB8({ mains: false }).mains).toBe(false);
    expect(viewOfB8({ powered: true, mains: false }).mains).toBe(false);
  });

  it("PR-05 keeps the pending setup profile and maps the NIBP part", () => {
    const view = viewOfB8({
      powered: true,
      pendingSetupProfileId: "als-training",
      nibp: { measuring: true, intervalMin: 2.5 },
    });
    expect(view.pendingSetupProfileId).toBe("als-training");
    expect(view.nibp).toEqual({ measuring: true, intervalMin: 2.5 });
  });

  it("PR-05 leaves out the batteries and every therapy part", () => {
    const view = viewOfB8({ powered: true, nibp: { measuring: false, intervalMin: null } });
    expect(Object.keys(view).sort()).toEqual([
      "mains",
      "mode",
      "nibp",
      "powered",
      "setupProfileId",
    ]);
  });
});

function viewOfD3(status: Record<string, unknown>): MonitorStatusView {
  return monitorStatusViewOf(
    DeviceStatusEnvelopeSchema.parse({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-d3",
      status: {
        powered: true,
        setupProfileId: "factory",
        batteries: { slot1: 80 },
        mains: false,
        ...status,
      },
    }),
  );
}

describe("monitorStatusViewOf for MonitorD3", () => {
  it("PR-05 maps a status that is off to powered, the profile, the battery and mains", () => {
    expect(viewOfD3({ powered: false })).toEqual({
      powered: false,
      setupProfileId: "factory",
      batteries: [{ slot: "slot1", level: { kind: "charged", chargePercent: 80 } }],
      mains: false,
    });
  });

  it("PR-05 maps an absent battery to the kind absent", () => {
    expect(viewOfD3({ batteries: { slot1: "absent" } }).batteries).toEqual([
      { slot: "slot1", level: { kind: "absent" } },
    ]);
  });

  it.each([
    ["monitor", "monitoring"],
    ["manual", "manual"],
    ["pacer", "pacer"],
    ["aed", "aed"],
  ] as const)("PR-05 maps the mode %s to the therapy mode %s", (mode, therapyMode) => {
    expect(viewOfD3({ mode }).mode).toEqual({ name: mode, therapyMode });
  });

  it("PR-05 maps energy and shock count one to one, including zero", () => {
    const view = viewOfD3({ selectedEnergyJ: 1, shockCount: 0 });
    expect(view.selectedEnergyJ).toBe(1);
    expect(view.shockCount).toBe(0);
  });

  it.each([true, false])("PR-05 maps sync.on %s without a sync mode", (on) => {
    expect(viewOfD3({ sync: { on } }).sync).toEqual({ on });
  });

  it("PR-05 maps the pacer with the quarter-rate pause and no overdrive", () => {
    const pacer = {
      on: true,
      rateBpm: 80,
      currentMa: 70,
      mode: "demand",
      paused: true,
      pauseKind: "quarterRate",
    };
    expect(viewOfD3({ pacer }).pacer).toEqual({
      on: true,
      rateBpm: 80,
      currentMa: 70,
      demand: true,
      paused: true,
      pauseKind: "quarterRate",
    });
  });

  it("PR-05 maps the fixed mode to demand false and leaves out the pause kind", () => {
    const pacer = { on: true, rateBpm: 80, currentMa: 70, mode: "fixed", paused: false };
    expect(viewOfD3({ pacer }).pacer).toEqual({
      on: true,
      rateBpm: 80,
      currentMa: 70,
      demand: false,
      paused: false,
    });
  });

  it("PR-05 keeps the pending setup profile and maps NIBP and mains", () => {
    const view = viewOfD3({
      pendingSetupProfileId: "aed-training",
      mains: true,
      nibp: { measuring: true, intervalMin: 90 },
    });
    expect(view.pendingSetupProfileId).toBe("aed-training");
    expect(view.mains).toBe(true);
    expect(view.nibp).toEqual({ measuring: true, intervalMin: 90 });
  });
});

describe("BatteryLevelViewSchema", () => {
  it.each([
    { kind: "charged", chargePercent: 0 },
    { kind: "charged", chargePercent: 100 },
    { kind: "unrecognised" },
    { kind: "faulty" },
    { kind: "absent" },
  ])("accepts the battery level %j", (level) => {
    expect(BatteryLevelViewSchema.safeParse(level).success).toBe(true);
  });

  it.each([
    { kind: "charged" },
    { kind: "charged", chargePercent: 101 },
    { kind: "charged", chargePercent: -1 },
    { kind: "absent", chargePercent: 5 },
    { kind: "empty" },
    "absent",
    null,
  ])("rejects the battery level %j", (level) => {
    expect(BatteryLevelViewSchema.safeParse(level).success).toBe(false);
  });

  it("accepts the battery wells of a MonitorL15 status", () => {
    const well = MonitorL15BatterySchema.parse({ kind: "charged", chargePercent: 50 });
    expect(BatteryLevelViewSchema.parse(well)).toEqual(well);
  });
});

describe("MONITOR_STATUS_VIEWS", () => {
  it("has an entry for every device id", () => {
    expectTypeOf<keyof typeof MONITOR_STATUS_VIEWS>().toEqualTypeOf<DeviceId>();
    expect(Object.keys(MONITOR_STATUS_VIEWS).sort()).toEqual([...DeviceIdSchema.options].sort());
  });

  it("does not compile without an entry for a device id", () => {
    const accept = (registry: MonitorStatusViewRegistry): MonitorStatusViewRegistry => registry;
    expect(accept(MONITOR_STATUS_VIEWS)).toBe(MONITOR_STATUS_VIEWS);
    // @ts-expect-error a registry without an entry for every device id must not compile
    const incomplete = accept({});
    expect(incomplete).toEqual({});
  });

  it("types the mapper of a model with the status of that model", () => {
    expectTypeOf<MonitorStatusViewMapper<"monitor-l15">>().parameter(0).toHaveProperty("syncOn");
  });
});
