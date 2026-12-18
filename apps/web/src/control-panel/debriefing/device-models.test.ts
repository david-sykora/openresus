import { describe, expect, it } from "vitest";

import {
  DeviceConditionsEnvelopeSchema,
  DeviceInstanceIdSchema,
  DeviceStatusEnvelopeSchema,
  SessionDeviceSchema,
} from "@openresus/protocol";

import { deviceModelsOf } from "./device-models.js";

const ID_A = DeviceInstanceIdSchema.parse("323e4567-e89b-82d3-a456-426614174001");
const ID_B = DeviceInstanceIdSchema.parse("323e4567-e89b-82d3-a456-426614174002");
const ID_C = DeviceInstanceIdSchema.parse("323e4567-e89b-82d3-a456-426614174003");

const SESSION_DEVICE = SessionDeviceSchema.parse({
  deviceInstanceId: ID_A,
  deviceId: "monitor-l15",
  connected: true,
  label: null,
  setupProfileId: null,
});

const STATUS_OF_REMOVED = DeviceStatusEnvelopeSchema.parse({
  deviceInstanceId: ID_B,
  deviceId: "monitor-c3",
  status: {
    powered: true,
    setupProfileId: "factory",
    batteries: { slot1: 100, slot2: 100, slot3: 100 },
    mains: false,
  },
});

const CONDITIONS_OF_THIRD = DeviceConditionsEnvelopeSchema.parse({
  deviceInstanceId: ID_C,
  deviceId: "monitor-c3",
  conditions: { mains: true },
});

describe("deviceModelsOf", () => {
  it("CC-14 knows the devices of the session and every instance seen in a status or conditions envelope", () => {
    const models = deviceModelsOf([SESSION_DEVICE], [STATUS_OF_REMOVED], [CONDITIONS_OF_THIRD]);
    expect([...models.entries()]).toEqual([
      [ID_B, "monitor-c3"],
      [ID_C, "monitor-c3"],
      [ID_A, "monitor-l15"],
    ]);
  });

  it("CC-14 lets the session win and knows nothing of an instance the page has not seen (OQ-826)", () => {
    const wrong = DeviceStatusEnvelopeSchema.parse({
      ...STATUS_OF_REMOVED,
      deviceInstanceId: ID_A,
    });
    const models = deviceModelsOf([SESSION_DEVICE], [wrong], []);
    expect(models.get(ID_A)).toBe("monitor-l15");
    expect(models.get(ID_C)).toBeUndefined();
    expect(deviceModelsOf([], [], []).size).toBe(0);
  });
});
