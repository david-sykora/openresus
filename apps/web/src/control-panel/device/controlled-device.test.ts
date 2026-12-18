import { createRoot } from "solid-js";
import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/kernel";

import { TEST_DEVICE_INSTANCE_ID } from "../../session/fixtures.test-support.js";
import { createFakeInstructorClient } from "../client/fake-instructor-client.test-support.js";
import { deviceWire } from "../patient/pacing/pacing.test-support.js";
import { createControlledDevice } from "./controlled-device.js";
import { DEVICE_SELECTION_STORAGE_KEY } from "./device-selection.js";

import type { KeyValueStore } from "../../services/app-services.js";

const SECOND = "423e4567-e89b-42d3-a456-426614174003";

function memoryStore(initial: Readonly<Record<string, string>> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key): string | null => data.get(key) ?? null,
    setItem: (key, value): void => {
      data.set(key, value);
    },
  };
}

describe("the controlled device of the run screen", () => {
  it("PV-05 MP-12 controls the first connected device until Control chooses another, and remembers it", () => {
    const store = memoryStore();
    const fake = createFakeInstructorClient({
      clock: createFakeClock(0),
      startedAtMs: 0,
      devices: [
        { ...deviceWire(TEST_DEVICE_INSTANCE_ID), deviceId: "monitor-c3", connected: false },
        deviceWire(SECOND),
      ],
    });
    createRoot((dispose) => {
      const controlled = createControlledDevice(fake.client, store);
      expect(controlled.controlled()?.deviceInstanceId).toBe(SECOND);
      controlled.select(TEST_DEVICE_INSTANCE_ID);
      expect(controlled.controlled()?.deviceId).toBe("monitor-c3");
      expect(store.getItem(DEVICE_SELECTION_STORAGE_KEY)).toBe(TEST_DEVICE_INSTANCE_ID);
      dispose();
    });
  });

  it("MP-12 controls the first connected monitor, else the first one, else none", () => {
    const fake = createFakeInstructorClient({
      clock: createFakeClock(0),
      startedAtMs: 0,
      devices: [
        { ...deviceWire(TEST_DEVICE_INSTANCE_ID), connected: false },
        { ...deviceWire(SECOND), deviceId: "monitor-b8" },
      ],
    });
    createRoot((dispose) => {
      const controlled = createControlledDevice(fake.client, memoryStore());
      expect(controlled.controlled()?.deviceInstanceId).toBe(SECOND);
      fake.setDevices([{ ...deviceWire(TEST_DEVICE_INSTANCE_ID), connected: false }]);
      expect(controlled.controlled()?.deviceInstanceId).toBe(TEST_DEVICE_INSTANCE_ID);
      fake.setDevices([]);
      expect(controlled.controlled()).toBeUndefined();
      dispose();
    });
  });

  it("PV-05 reads the choice of an earlier visit and falls back when that device is gone", () => {
    const store = memoryStore({ [DEVICE_SELECTION_STORAGE_KEY]: SECOND });
    const fake = createFakeInstructorClient({
      clock: createFakeClock(0),
      startedAtMs: 0,
      devices: [deviceWire(TEST_DEVICE_INSTANCE_ID), deviceWire(SECOND)],
    });
    createRoot((dispose) => {
      const controlled = createControlledDevice(fake.client, store);
      expect(controlled.controlled()?.deviceInstanceId).toBe(SECOND);
      fake.setDevices([deviceWire(TEST_DEVICE_INSTANCE_ID)]);
      expect(controlled.controlled()?.deviceInstanceId).toBe(TEST_DEVICE_INSTANCE_ID);
      fake.setDevices([]);
      expect(controlled.controlled()).toBeUndefined();
      expect(controlled.devices()).toEqual([]);
      dispose();
    });
  });
});
