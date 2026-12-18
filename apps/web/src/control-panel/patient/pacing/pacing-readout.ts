import { monitorStatusViewOf } from "@openresus/protocol";
import type {
  DeviceStatusEnvelope,
  Flags,
  MonitorPacerView,
  SessionDevice,
} from "@openresus/protocol";

/** One device that paces, as the card and the bottom bar show it (PS-01, PS-03). */
export interface PacingRow {
  readonly deviceInstanceId: string;
  /** The name of the device in a list (FX-06). */
  readonly name: string;
  /** The device is connected; a disconnected one keeps its row, muted, and is left out of the indicator. */
  readonly connected: boolean;
  readonly pacer: MonitorPacerView;
}

/** What the patient's pacing capture is, from the snapshot flags (PS-01). */
export type CaptureState = "mechanical" | "electrical" | "none";

/** The pacer a device reported last, in the model-neutral status view. */
function pacerOf(
  statuses: readonly DeviceStatusEnvelope[],
  device: SessionDevice,
): MonitorPacerView | undefined {
  const found = statuses.find((item) => item.deviceInstanceId === device.deviceInstanceId);
  return found === undefined ? undefined : monitorStatusViewOf(found).pacer;
}

/**
 * The devices of the session whose pacer is on, in the order of `session:state.devices`. "Paces"
 * means `pacer.on`, also at 0 mA or paused. Devices that are not in the session have no row.
 *
 * @param devices - `session:state.devices`.
 * @param statuses - The latest status of every device.
 * @param names - The name of each device by its instance id.
 */
export function pacingRows(
  devices: readonly SessionDevice[],
  statuses: readonly DeviceStatusEnvelope[],
  names: ReadonlyMap<string, string>,
): readonly PacingRow[] {
  return devices.flatMap((device) => {
    const pacer = pacerOf(statuses, device);
    if (pacer?.on !== true) {
      return [];
    }
    return [
      {
        deviceInstanceId: device.deviceInstanceId,
        name: names.get(device.deviceInstanceId) ?? device.deviceId,
        connected: device.connected,
        pacer,
      },
    ];
  });
}

/**
 * Whether a connected device of the session paces: the card expands and the bottom bar shows the
 * indicator for it (PS-03).
 *
 * @param devices - `session:state.devices`.
 * @param statuses - The latest status of every device.
 */
export function anyDevicePaces(
  devices: readonly SessionDevice[],
  statuses: readonly DeviceStatusEnvelope[],
): boolean {
  return devices.some((device) => device.connected && pacerOf(statuses, device)?.on === true);
}

/**
 * The rows that count as pacing: the connected ones. The card expands for them and the bottom bar
 * shows them; a disconnected device is only a muted row of the card.
 *
 * @param rows - The rows of {@link pacingRows}.
 */
export function connectedRows(rows: readonly PacingRow[]): readonly PacingRow[] {
  return rows.filter((row) => row.connected);
}

/**
 * Electrical capture is the pacing rule of the server holding (`pacingCaptured`); it is mechanical
 * when the patient also has a pulse (PS-01).
 *
 * @param flags - The flags of the snapshot; `undefined` before the first snapshot.
 */
export function captureState(
  flags: Pick<Flags, "pacingCaptured" | "pulsePresent"> | undefined,
): CaptureState {
  if (flags?.pacingCaptured !== true) {
    return "none";
  }
  return flags.pulsePresent ? "mechanical" : "electrical";
}
