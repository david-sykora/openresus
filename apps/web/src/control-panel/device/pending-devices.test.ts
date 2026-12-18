import { describe, expect, it } from "vitest";

import { DeviceInstanceIdSchema } from "@openresus/protocol";
import type { SessionDevice } from "@openresus/protocol";

import {
  PENDING_DEVICES_STORAGE_KEY,
  readPendingSlots,
  slotAgeMinutes,
  stillPending,
  withSlotFor,
  withoutSlotFor,
  writePendingSlots,
} from "./pending-devices.js";

import type { KeyValueStore } from "../../services/app-services.js";
import type { PendingSlot } from "./pending-devices.js";

const SESSION = "123e4567-e89b-42d3-a456-426614174000";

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
  suffix: string,
  deviceId: "monitor-l15" | "monitor-c3",
  connected = true,
): SessionDevice {
  return {
    deviceInstanceId: DeviceInstanceIdSchema.parse(`323e4567-e89b-42d3-a456-4266141740${suffix}`),
    deviceId,
    connected,
    label: null,
    setupProfileId: null,
  };
}

describe("pending monitor slots", () => {
  it("PV-07 keeps the slots under one key of the tab storage and reads them back", () => {
    const store = memoryStore();
    const slots: readonly PendingSlot[] = [
      { model: "monitor-c3", createdMs: 61_000, knownIds: [] },
    ];
    writePendingSlots(store, SESSION, slots);
    expect(PENDING_DEVICES_STORAGE_KEY).toBe("openresus.controlPanel.pendingDevices.v1");
    expect(store.getItem(PENDING_DEVICES_STORAGE_KEY)).toContain('"monitor-c3"');
    expect(readPendingSlots(store, SESSION)).toEqual(slots);
  });

  it.each([
    ["is not JSON", "{"],
    ["is not the stored shape", JSON.stringify({ slots: [] })],
    [
      "has an unknown model",
      JSON.stringify({
        sessionId: SESSION,
        slots: [{ model: "pump-1", createdMs: 0, knownIds: [] }],
      }),
    ],
    [
      "has a negative time",
      JSON.stringify({
        sessionId: SESSION,
        slots: [{ model: "monitor-l15", createdMs: -1, knownIds: [] }],
      }),
    ],
    [
      "has an extra field",
      JSON.stringify({
        sessionId: SESSION,
        slots: [{ model: "monitor-l15", createdMs: 0, knownIds: [], x: 1 }],
      }),
    ],
    [
      "belongs to another session",
      JSON.stringify({
        sessionId: "other",
        slots: [{ model: "monitor-l15", createdMs: 0, knownIds: [] }],
      }),
    ],
  ])("PV-07 drops a stored value that %s", (_why, raw) => {
    expect(readPendingSlots(memoryStore({ [PENDING_DEVICES_STORAGE_KEY]: raw }), SESSION)).toEqual(
      [],
    );
  });

  it("PV-07 reads nothing from an empty storage and keeps one slot per model", () => {
    expect(readPendingSlots(memoryStore(), SESSION)).toEqual([]);
    const twice = JSON.stringify({
      sessionId: SESSION,
      slots: [
        { model: "monitor-l15", createdMs: 1, knownIds: [] },
        { model: "monitor-l15", createdMs: 2, knownIds: [] },
      ],
    });
    expect(
      readPendingSlots(memoryStore({ [PENDING_DEVICES_STORAGE_KEY]: twice }), SESSION),
    ).toEqual([{ model: "monitor-l15", createdMs: 1, knownIds: [] }]);
  });

  it("PV-07 makes one slot per model and a second request for the same model reuses it", () => {
    const devices = [device("11", "monitor-l15"), device("21", "monitor-c3")];
    const first = withSlotFor([], "monitor-c3", devices, 90_500.7);
    expect(first).toEqual([
      { model: "monitor-c3", createdMs: 90_500, knownIds: [devices[1]?.deviceInstanceId] },
    ]);
    expect(withSlotFor(first, "monitor-c3", devices, 200_000)).toBe(first);
    const both = withSlotFor(first, "monitor-l15", devices, 95_000);
    expect(both.map((slot) => slot.model)).toEqual(["monitor-c3", "monitor-l15"]);
    expect(withoutSlotFor(both, "monitor-c3").map((slot) => slot.model)).toEqual(["monitor-l15"]);
    expect(withoutSlotFor([], "monitor-c3")).toEqual([]);
  });

  it("PV-07 replaces a slot by the first device of its model that joins after it, and by no other", () => {
    const known = device("21", "monitor-c3", false);
    const slots = withSlotFor([], "monitor-c3", [known], 1_000);
    expect(stillPending(slots, [])).toEqual(slots);
    expect(stillPending(slots, [known])).toEqual(slots);
    expect(stillPending(slots, [known, device("11", "monitor-l15")])).toEqual(slots);
    expect(stillPending(slots, [known, device("22", "monitor-c3")])).toEqual([]);
    expect(stillPending(slots, [known, device("22", "monitor-c3", false)])).toEqual([]);
  });

  it("PV-07 counts whole minutes since the link was made and never goes below zero", () => {
    const slot: PendingSlot = { model: "monitor-l15", createdMs: 60_000, knownIds: [] };
    expect(slotAgeMinutes(slot, 60_000)).toBe(0);
    expect(slotAgeMinutes(slot, 119_999)).toBe(0);
    expect(slotAgeMinutes(slot, 120_000)).toBe(1);
    expect(slotAgeMinutes(slot, 60_000 + 7 * 60_000 + 59_000)).toBe(7);
    expect(slotAgeMinutes(slot, 10_000)).toBe(0);
  });
});
