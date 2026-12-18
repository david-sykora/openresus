import type { DeviceId } from "./identifiers.js";

/** What kind of device a model is. The same words as the `kind` of a device manifest. */
export type DeviceKind = "monitor" | "pump" | "ventilator";

/**
 * The kind of every device model. The protocol offers it to tell a monitor from another device; no
 * code outside the tests reads it since the session lost its monitor model (ADR 0028). Adding a device
 * id without an entry here does not compile.
 */
export const DEVICE_KINDS: Readonly<Record<DeviceId, DeviceKind>> = {
  "monitor-l15": "monitor",
  "monitor-c3": "monitor",
  "monitor-b8": "monitor",
  "monitor-d3": "monitor",
  "monitor-g1": "monitor",
};

// A map, so that a device id coming from outside is never used as a property name.
const KINDS_BY_DEVICE: ReadonlyMap<string, DeviceKind> = new Map(Object.entries(DEVICE_KINDS));

/**
 * The kind of a device model.
 *
 * @param deviceId - The device model.
 * @returns The kind, or `undefined` for an unknown model.
 */
export function deviceKindOf(deviceId: string): DeviceKind | undefined {
  return KINDS_BY_DEVICE.get(deviceId);
}
