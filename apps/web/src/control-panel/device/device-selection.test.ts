import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { SessionDevice } from "@openresus/protocol";

import {
  DEVICE_SELECTION_STORAGE_KEY,
  readSelectedDeviceId,
  resolveControlledDevice,
  writeSelectedDeviceId,
} from "./device-selection.js";

import type { KeyValueStore } from "../../services/app-services.js";

const ID_A = DeviceInstanceIdSchema.parse("323e4567-e89b-82d3-a456-426614174002");
const ID_B = DeviceInstanceIdSchema.parse("423e4567-e89b-82d3-a456-426614174003");

function memoryStore(initial: Readonly<Record<string, string>> = {}): KeyValueStore {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key: string): string | null => data.get(key) ?? null,
    setItem: (key: string, value: string): void => {
      data.set(key, value);
    },
  };
}

function device(
  deviceInstanceId: typeof ID_A,
  deviceId: "monitor-l15" | "monitor-c3",
  connected = true,
): SessionDevice {
  return {
    deviceInstanceId,
    deviceId,
    connected,
    label: null,
    setupProfileId: null,
  };
}

describe("device-selection", () => {
  it("DV-01 stores and reads the selected device instance id", () => {
    const store = memoryStore();
    writeSelectedDeviceId(store, ID_A);
    expect(store.getItem(DEVICE_SELECTION_STORAGE_KEY)).toBe(ID_A);
    expect(readSelectedDeviceId(store)).toBe(ID_A);
  });

  it("DV-01 drops an empty stored selection", () => {
    const store = memoryStore({ [DEVICE_SELECTION_STORAGE_KEY]: "" });
    expect(readSelectedDeviceId(store)).toBeUndefined();
  });

  it("PV-05 resolves the stored id when it is still in the session", () => {
    const devices = [device(ID_A, "monitor-l15"), device(ID_B, "monitor-l15")];
    expect(resolveControlledDevice(devices, ID_B)?.deviceInstanceId).toBe(ID_B);
  });

  it("PV-05 falls back to the first device when the stored id is gone", () => {
    const devices = [device(ID_A, "monitor-l15")];
    expect(resolveControlledDevice(devices, "missing")?.deviceInstanceId).toBe(ID_A);
  });

  it("MP-12 returns undefined, no placeholder of a model, when there is no device", () => {
    expect(resolveControlledDevice([], undefined)).toBeUndefined();
    expect(resolveControlledDevice([], ID_A)).toBeUndefined();
  });

  describe("without a monitor model of the session (MP-12)", () => {
    it("MP-12 prefers the connected instance before an older one", () => {
      const devices = [device(ID_A, "monitor-l15", false), device(ID_B, "monitor-l15")];
      expect(resolveControlledDevice(devices, undefined)?.deviceInstanceId).toBe(ID_B);
    });

    it("MP-12 takes the first connected device, whatever its model", () => {
      const devices = [device(ID_A, "monitor-l15"), device(ID_B, "monitor-c3")];
      expect(resolveControlledDevice(devices, undefined)?.deviceInstanceId).toBe(ID_A);
      expect(
        resolveControlledDevice(
          [device(ID_A, "monitor-c3", false), device(ID_B, "monitor-l15")],
          undefined,
        )?.deviceInstanceId,
      ).toBe(ID_B);
    });

    it("MP-12 falls back to the first device while every device is disconnected", () => {
      const devices = [device(ID_A, "monitor-l15", false), device(ID_B, "monitor-c3", false)];
      expect(resolveControlledDevice(devices, undefined)?.deviceInstanceId).toBe(ID_A);
    });

    it("PV-05 keeps an explicit choice of a disconnected device", () => {
      const devices = [device(ID_A, "monitor-c3", false), device(ID_B, "monitor-l15")];
      expect(resolveControlledDevice(devices, ID_A)?.deviceInstanceId).toBe(ID_A);
    });
  });
});
