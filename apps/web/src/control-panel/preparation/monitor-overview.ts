import type { AnyDeviceDefinition } from "@openresus/device-sdk";
import type { SessionDevice } from "@openresus/protocol";

import { isMonitorDevice } from "../layout/session-monitor.js";

/** The monitors of the session and how many of them are connected or lost (SX-09). */
export interface MonitorOverview {
  /** The monitors that joined, in join order; a lost one stays in the list. */
  readonly monitors: readonly SessionDevice[];
  /** How many of them are connected now. */
  readonly connected: number;
  /** How many of them were connected once and are not any more. */
  readonly lost: number;
}

/**
 * Counts the monitors of the session. A device of another kind is not a monitor and is left out.
 *
 * @param devices - `session:state.devices`.
 * @param registry - The device registry, which tells the kind of each model.
 */
export function monitorOverview(
  devices: readonly SessionDevice[],
  registry: readonly AnyDeviceDefinition[],
): MonitorOverview {
  const monitors = devices.filter((device) => isMonitorDevice(device, registry));
  const connected = monitors.filter((device) => device.connected).length;
  return { monitors, connected, lost: monitors.length - connected };
}

/**
 * Whether the code block shows its one line with "QR and link" instead of the QR code and the link
 * (SX-09): while at least one monitor is connected and none is lost, unless the user unfolded it. A
 * lost monitor, or no monitor at all, unfolds the block by itself.
 *
 * @param overview - The monitors of the session.
 * @param unfolded - The user opened the block; it stays open until the page reloads.
 */
export function isCodeFolded(overview: MonitorOverview, unfolded: boolean): boolean {
  return !unfolded && isCodeFoldable(overview);
}

/**
 * Whether the block can be folded at all (SX-09): while a monitor is lost, or none is connected,
 * the block is open by itself and its "QR and link" toggle would do nothing, so the page leaves it
 * out.
 *
 * @param overview - The monitors of the session.
 */
export function isCodeFoldable(overview: MonitorOverview): boolean {
  return overview.connected > 0 && overview.lost === 0;
}
