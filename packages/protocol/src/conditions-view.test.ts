import { describe, expect, expectTypeOf, it } from "vitest";

import {
  CONDITIONS_VIEWS,
  batterySlotOfWell,
  batterySlotsOf,
  conditionsEnvelopeFromView,
  conditionsViewOf,
  emptyConditionsView,
  wellOfBatterySlot,
} from "./conditions-view.js";
import { DeviceConditionsEnvelopeSchema } from "./device-conditions.js";
import { DeviceIdSchema } from "./identifiers.js";

import type { ConditionsViewRegistry, MonitorConditionsView } from "./conditions-view.js";
import type { DeviceConditionsEnvelope } from "./device-conditions.js";
import type { DeviceId } from "./identifiers.js";

const INSTANCE_ID = DeviceConditionsEnvelopeSchema.parse({
  deviceInstanceId: "223e4567-e89b-42d3-a456-426614174001",
  deviceId: "monitor-l15",
  conditions: {},
}).deviceInstanceId;

function envelopeOf(conditions: Record<string, unknown>): DeviceConditionsEnvelope {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: INSTANCE_ID,
    deviceId: "monitor-l15",
    conditions,
  });
}

describe("conditionsViewOf for MonitorL15", () => {
  it("lists both slots in order, without a level, when nothing was set", () => {
    expect(conditionsViewOf(envelopeOf({}))).toEqual({
      batteries: [{ slot: "well1" }, { slot: "well2" }],
    });
  });

  it("maps wells to slots, auxPower to mains and keeps the other conditions", () => {
    const view = conditionsViewOf(
      envelopeOf({
        well1: 20,
        well2: "absent",
        auxPower: true,
        therapyCable: false,
        nextNibpFailure: "motion",
      }),
    );
    expect(view).toEqual({
      batteries: [
        { slot: "well1", level: 20 },
        { slot: "well2", level: "absent" },
      ],
      mains: true,
      therapyCable: false,
      nextNibpFailure: "motion",
    });
  });

  it("keeps a charge of 0 and a mains value of false as set", () => {
    const view = conditionsViewOf(envelopeOf({ well2: 0, auxPower: false }));
    expect(view.batteries).toEqual([{ slot: "well1" }, { slot: "well2", level: 0 }]);
    expect(view.mains).toBe(false);
  });
});

describe("conditionsEnvelopeFromView for MonitorL15", () => {
  it("builds the wire conditions of only what the view sets", () => {
    const view: MonitorConditionsView = {
      batteries: [{ slot: "well2", level: 64 }],
      mains: false,
      nextNibpFailure: "airLeak",
    };
    const envelope = conditionsEnvelopeFromView(INSTANCE_ID, "monitor-l15", view);
    expect(envelope).toEqual({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: { well2: 64, auxPower: false, nextNibpFailure: "airLeak" },
    });
    expect(DeviceConditionsEnvelopeSchema.safeParse(envelope).success).toBe(true);
  });

  it("builds empty conditions from an empty view", () => {
    expect(conditionsEnvelopeFromView(INSTANCE_ID, "monitor-l15", { batteries: [] })).toEqual({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-l15",
      conditions: {},
    });
  });

  it("reads back to the same view in both directions", () => {
    const wire = envelopeOf({ well1: 5, well2: "absent", auxPower: true, therapyCable: true });
    const view = conditionsViewOf(wire);
    expect(conditionsEnvelopeFromView(INSTANCE_ID, "monitor-l15", view)).toEqual(wire);
  });
});

function envelopeOfC3(conditions: Record<string, unknown>): DeviceConditionsEnvelope {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: INSTANCE_ID,
    deviceId: "monitor-c3",
    conditions,
  });
}

describe("conditions view of MonitorC3", () => {
  it("CP-04 lists the three slots in order, without a level, when nothing was set", () => {
    expect(conditionsViewOf(envelopeOfC3({}))).toEqual({
      batteries: [{ slot: "slot1" }, { slot: "slot2" }, { slot: "slot3" }],
    });
  });

  it("CP-04 maps the slots, keeps mains, the therapy cable and the next NIBP failure", () => {
    const view = conditionsViewOf(
      envelopeOfC3({
        slot1: 20,
        slot2: "absent",
        slot3: 0,
        mains: false,
        therapyCable: false,
        nextNibpFailure: "airLeak",
      }),
    );
    expect(view).toEqual({
      batteries: [
        { slot: "slot1", level: 20 },
        { slot: "slot2", level: "absent" },
        { slot: "slot3", level: 0 },
      ],
      mains: false,
      therapyCable: false,
      nextNibpFailure: "airLeak",
    });
  });

  it("CP-04 builds the wire conditions of only what the view sets", () => {
    const view: MonitorConditionsView = {
      batteries: [{ slot: "slot3", level: 64 }],
      mains: true,
    };
    const envelope = conditionsEnvelopeFromView(INSTANCE_ID, "monitor-c3", view);
    expect(envelope).toEqual({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-c3",
      conditions: { slot3: 64, mains: true },
    });
    expect(DeviceConditionsEnvelopeSchema.safeParse(envelope).success).toBe(true);
  });

  it("CP-04 reads back to the same view in both directions", () => {
    const wire = envelopeOfC3({
      slot1: 5,
      slot2: "absent",
      slot3: 100,
      mains: true,
      therapyCable: true,
      nextNibpFailure: "motion",
    });
    expect(conditionsEnvelopeFromView(INSTANCE_ID, "monitor-c3", conditionsViewOf(wire))).toEqual(
      wire,
    );
  });

  it("CP-04 names the slots slot1 to slot3 and numbers them from 1", () => {
    expect(batterySlotsOf("monitor-c3")).toEqual(["slot1", "slot2", "slot3"]);
    expect(batterySlotOfWell("monitor-c3", 3)).toBe("slot3");
    expect(wellOfBatterySlot("monitor-c3", "slot2")).toBe(2);
    expect(emptyConditionsView("monitor-c3").batteries).toHaveLength(3);
  });

  it.each([0, 4, 1.5])("CP-04 has no slot for the well number %s of MonitorC3", (well) => {
    expect(batterySlotOfWell("monitor-c3", well)).toBeUndefined();
  });

  it("CP-04 gives a model with fewer slots no slot for well 3", () => {
    expect(batterySlotOfWell("monitor-l15", 3)).toBeUndefined();
  });
});

function envelopeOfB8(conditions: Record<string, unknown>): DeviceConditionsEnvelope {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: INSTANCE_ID,
    deviceId: "monitor-b8",
    conditions,
  });
}

describe("conditions view of MonitorB8", () => {
  it("PR-07 has no battery slot and no well", () => {
    expect(batterySlotsOf("monitor-b8")).toEqual([]);
    expect(CONDITIONS_VIEWS["monitor-b8"].batterySlots).toEqual([]);
    expect(batterySlotOfWell("monitor-b8", 1)).toBeUndefined();
    expect(wellOfBatterySlot("monitor-b8", "slot1")).toBeUndefined();
    expect(emptyConditionsView("monitor-b8")).toEqual({ batteries: [] });
  });

  it("PR-07 maps mains and the next NIBP failure and nothing else", () => {
    expect(conditionsViewOf(envelopeOfB8({}))).toEqual({ batteries: [] });
    expect(conditionsViewOf(envelopeOfB8({ mains: false, nextNibpFailure: "timeOut" }))).toEqual({
      batteries: [],
      mains: false,
      nextNibpFailure: "timeOut",
    });
  });

  it("PR-07 builds the wire conditions without the therapy cable and the batteries", () => {
    const view: MonitorConditionsView = {
      batteries: [{ slot: "slot1", level: 64 }],
      mains: true,
      therapyCable: false,
      nextNibpFailure: "motion",
    };
    const envelope = conditionsEnvelopeFromView(INSTANCE_ID, "monitor-b8", view);
    expect(envelope).toEqual({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-b8",
      conditions: { mains: true, nextNibpFailure: "motion" },
    });
    expect(DeviceConditionsEnvelopeSchema.safeParse(envelope).success).toBe(true);
  });

  it("PR-07 reads back to the same view in both directions", () => {
    const wire = envelopeOfB8({ mains: true, nextNibpFailure: "weakPulse" });
    expect(conditionsEnvelopeFromView(INSTANCE_ID, "monitor-b8", conditionsViewOf(wire))).toEqual(
      wire,
    );
  });
});

function envelopeOfD3(conditions: Record<string, unknown>): DeviceConditionsEnvelope {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: INSTANCE_ID,
    deviceId: "monitor-d3",
    conditions,
  });
}

describe("conditions view of MonitorD3", () => {
  it("PR-07 has the one battery slot slot1, which is well 1", () => {
    expect(batterySlotsOf("monitor-d3")).toEqual(["slot1"]);
    expect(CONDITIONS_VIEWS["monitor-d3"].batterySlots).toEqual(["slot1"]);
    expect(batterySlotOfWell("monitor-d3", 1)).toBe("slot1");
    expect(wellOfBatterySlot("monitor-d3", "slot1")).toBe(1);
    expect(emptyConditionsView("monitor-d3")).toEqual({ batteries: [{ slot: "slot1" }] });
  });

  it.each([0, 2, 3, 1.5])("PR-07 has no slot for the well number %s", (well) => {
    expect(batterySlotOfWell("monitor-d3", well)).toBeUndefined();
  });

  it("PR-07 maps no conditions to the empty slot", () => {
    expect(conditionsViewOf(envelopeOfD3({}))).toEqual({ batteries: [{ slot: "slot1" }] });
  });

  it("PR-07 maps the four conditions to the view", () => {
    const wire = { slot1: "absent", mains: true, therapyCable: false, nextNibpFailure: "motion" };
    expect(conditionsViewOf(envelopeOfD3(wire))).toEqual({
      batteries: [{ slot: "slot1", level: "absent" }],
      mains: true,
      therapyCable: false,
      nextNibpFailure: "motion",
    });
  });

  it("PR-07 builds the wire conditions of the view and ignores slots the model has not", () => {
    const view: MonitorConditionsView = {
      batteries: [
        { slot: "slot1", level: 64 },
        { slot: "slot2", level: 10 },
      ],
      mains: true,
      therapyCable: true,
      nextNibpFailure: "airLeak",
    };
    const envelope = conditionsEnvelopeFromView(INSTANCE_ID, "monitor-d3", view);
    expect(envelope).toEqual({
      deviceInstanceId: INSTANCE_ID,
      deviceId: "monitor-d3",
      conditions: { slot1: 64, mains: true, therapyCable: true, nextNibpFailure: "airLeak" },
    });
    expect(DeviceConditionsEnvelopeSchema.safeParse(envelope).success).toBe(true);
  });

  it("PR-07 reads back to the same view in both directions", () => {
    const wire = envelopeOfD3({ slot1: 12, therapyCable: true });
    expect(conditionsEnvelopeFromView(INSTANCE_ID, "monitor-d3", conditionsViewOf(wire))).toEqual(
      wire,
    );
  });
});

describe("battery slots", () => {
  it("names the slots of MonitorL15 well1 and well2 and numbers them from 1", () => {
    expect(batterySlotsOf("monitor-l15")).toEqual(["well1", "well2"]);
    expect(batterySlotOfWell("monitor-l15", 1)).toBe("well1");
    expect(batterySlotOfWell("monitor-l15", 2)).toBe("well2");
    expect(wellOfBatterySlot("monitor-l15", "well1")).toBe(1);
    expect(wellOfBatterySlot("monitor-l15", "well2")).toBe(2);
  });

  it.each([0, -1, 3, 1.5])("has no slot for the well number %s", (well) => {
    expect(batterySlotOfWell("monitor-l15", well)).toBeUndefined();
  });

  it("has no well for an unknown slot and no slots for an unknown model", () => {
    expect(wellOfBatterySlot("monitor-l15", "well3")).toBeUndefined();
    expect(batterySlotsOf("monitor-x9")).toEqual([]);
    expect(emptyConditionsView("monitor-x9")).toEqual({ batteries: [] });
  });

  it("gives an empty view that lists every slot of the model", () => {
    expect(emptyConditionsView("monitor-l15")).toEqual({
      batteries: [{ slot: "well1" }, { slot: "well2" }],
    });
  });
});

describe("CONDITIONS_VIEWS", () => {
  it("has an entry for every device id", () => {
    expectTypeOf<keyof typeof CONDITIONS_VIEWS>().toEqualTypeOf<DeviceId>();
    expect(Object.keys(CONDITIONS_VIEWS).sort()).toEqual([...DeviceIdSchema.options].sort());
  });

  it("does not compile without an entry for a device id", () => {
    const accept = (registry: ConditionsViewRegistry): ConditionsViewRegistry => registry;
    // @ts-expect-error a registry without an entry for every device id must not compile
    const incomplete = accept({});
    expect(incomplete).toEqual({});
  });
});
