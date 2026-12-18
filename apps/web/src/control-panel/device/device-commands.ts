import { BatteryWellSchema } from "@openresus/protocol";
import type {
  DeviceInstanceId,
  EcgLeads,
  InstructorCommand,
  NibpFailureKind,
  SwitchAttachment,
} from "@openresus/protocol";

import { sendInstructorCommand } from "../patient/send-command.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { BatterySelectLevel } from "./battery-levels.js";
import type { z } from "zod";

/** Busy and refusal callbacks for device-tab commands. */
export interface DeviceCommandHandlers {
  readonly setBusy: (busy: boolean) => void;
  readonly onRefusal: () => void;
}

/** Battery well of `setBattery`: the number of a slot of the conditions view, from 1. */
export type BatteryWell = z.infer<typeof BatteryWellSchema>;

/**
 * The well that the slot at an index of the conditions view names (slot 0 is well 1).
 *
 * @param index - The index of the slot in the view's slot order.
 * @returns The well, or `undefined` when the protocol has no such well.
 */
export function wellOfSlotIndex(index: number): BatteryWell | undefined {
  const well = BatteryWellSchema.safeParse(index + 1);
  return well.success ? well.data : undefined;
}

function run(
  client: InstructorSessionClient,
  command: InstructorCommand,
  handlers: DeviceCommandHandlers,
): Promise<boolean> {
  return sendInstructorCommand(client, command, handlers.setBusy, () => {
    handlers.onRefusal();
  }).then((result) => result.ok);
}

/** Sends `setAttachment` for a boolean attachment (DV-03). */
export function sendSwitchAttachment(
  client: InstructorSessionClient,
  attachment: SwitchAttachment,
  value: boolean,
  handlers: DeviceCommandHandlers,
): Promise<boolean> {
  return run(client, { type: "setAttachment", attachment, value }, handlers);
}

/** Sends `setAttachment` for ECG leads (DV-03, MX-63). */
export function sendEcgLeads(
  client: InstructorSessionClient,
  value: EcgLeads,
  handlers: DeviceCommandHandlers,
): Promise<boolean> {
  return run(client, { type: "setAttachment", attachment: "ecgLeads", value }, handlers);
}

/** Sends `setTherapyCable` (DV-04). */
export function sendTherapyCable(
  client: InstructorSessionClient,
  deviceInstanceId: DeviceInstanceId,
  connected: boolean,
  handlers: DeviceCommandHandlers,
): void {
  void run(client, { type: "setTherapyCable", deviceInstanceId, connected }, handlers);
}

/** Sends `setBattery` (DV-04). */
export function sendBattery(
  client: InstructorSessionClient,
  deviceInstanceId: DeviceInstanceId,
  well: BatteryWell,
  levelPercent: BatterySelectLevel,
  handlers: DeviceCommandHandlers,
): void {
  void run(client, { type: "setBattery", deviceInstanceId, well, levelPercent }, handlers);
}

/** Sends `setAuxPower` (DV-04). */
export function sendAuxPower(
  client: InstructorSessionClient,
  deviceInstanceId: DeviceInstanceId,
  on: boolean,
  handlers: DeviceCommandHandlers,
): void {
  void run(client, { type: "setAuxPower", deviceInstanceId, on }, handlers);
}

/** Sends `setNextNibpFailure`; `null` clears the armed failure (NX-01). */
export function sendNextNibpFailure(
  client: InstructorSessionClient,
  deviceInstanceId: DeviceInstanceId,
  kind: NibpFailureKind | null,
  handlers: DeviceCommandHandlers,
): Promise<boolean> {
  return run(client, { type: "setNextNibpFailure", deviceInstanceId, kind }, handlers);
}

/** Sends `failNibpNow` for the measurement that is running on the device (NX-01). */
export function sendFailNibpNow(
  client: InstructorSessionClient,
  deviceInstanceId: DeviceInstanceId,
  kind: NibpFailureKind,
  handlers: DeviceCommandHandlers,
): Promise<boolean> {
  return run(client, { type: "failNibpNow", deviceInstanceId, kind }, handlers);
}
