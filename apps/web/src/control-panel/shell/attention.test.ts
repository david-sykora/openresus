import { describe, expect, it } from "vitest";

import { DeviceConditionsEnvelopeSchema, DeviceInstanceIdSchema } from "@openresus/protocol";
import type { SessionDevice } from "@openresus/protocol";

import { controlledNeedsAttention, deviceNeedsAttention } from "./attention.js";

const ID = DeviceInstanceIdSchema.parse("323e4567-e89b-42d3-a456-426614174002");

function device(connected: boolean): SessionDevice {
  return {
    deviceInstanceId: ID,
    deviceId: "monitor-l15",
    connected,
    label: null,
    setupProfileId: null,
  };
}

function cable(connected: boolean): ReturnType<typeof DeviceConditionsEnvelopeSchema.parse> {
  return DeviceConditionsEnvelopeSchema.parse({
    deviceInstanceId: ID,
    deviceId: "monitor-l15",
    conditions: { therapyCable: connected, well1: 100, well2: 100, auxPower: false },
  });
}

describe("the attention dot", () => {
  it("marks a disconnected device and a device whose therapy cable is reported disconnected", () => {
    expect(deviceNeedsAttention(device(false), [])).toBe(true);
    expect(deviceNeedsAttention(device(true), [cable(false)])).toBe(true);
    expect(deviceNeedsAttention(device(true), [cable(true)])).toBe(false);
    expect(deviceNeedsAttention(device(true), [])).toBe(false);
  });

  it("PV-05 follows the controlled device and marks the placeholder of a session without a device", () => {
    expect(controlledNeedsAttention(device(true), [])).toBe(false);
    expect(controlledNeedsAttention(device(false), [])).toBe(true);
    expect(controlledNeedsAttention(device(true), [cable(false)])).toBe(true);
    expect(controlledNeedsAttention(undefined, [])).toBe(true);
  });
});
