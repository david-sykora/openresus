import { z } from "zod";

import type { SessionDevice } from "@openresus/protocol";

import type { KeyValueStore } from "../../services/app-services.js";

/** Storage key of the selected device instance (DV-01). */
export const DEVICE_SELECTION_STORAGE_KEY = "openresus.controlPanel.selectedDevice.v1";

const SelectionSchema = z.string().min(1);

/**
 * Reads the stored device instance id. Invalid values are absent.
 *
 * @param store - Browser local store.
 */
export function readSelectedDeviceId(store: KeyValueStore): string | undefined {
  const parsed = SelectionSchema.safeParse(store.getItem(DEVICE_SELECTION_STORAGE_KEY));
  return parsed.success ? parsed.data : undefined;
}

/**
 * Writes the selected device instance id for this browser.
 *
 * @param store - Browser local store.
 * @param deviceInstanceId - Selected instance.
 */
export function writeSelectedDeviceId(store: KeyValueStore, deviceInstanceId: string): void {
  store.setItem(DEVICE_SELECTION_STORAGE_KEY, deviceInstanceId);
}

/**
 * Resolves the controlled device (PV-05, MP-12): the one chosen with "Control" while it is still in
 * the session, else the first connected device, else the first device even when it is disconnected;
 * `undefined` when the session has no device. The session has no monitor model (ADR 0028), so
 * nothing stands in for a monitor that has not joined.
 *
 * @param devices - `session:state.devices`, in join order.
 * @param storedId - Per-browser selection.
 */
export function resolveControlledDevice(
  devices: readonly SessionDevice[],
  storedId: string | undefined,
): SessionDevice | undefined {
  const stored = devices.find((device) => device.deviceInstanceId === storedId);
  return stored ?? devices.find((device) => device.connected) ?? devices[0];
}
