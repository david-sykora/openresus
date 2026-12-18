import { BatteryLevelPercentSchema } from "@openresus/protocol";
import type { DeviceInstanceId, InstructorCommand, SessionDevice } from "@openresus/protocol";

/** The two battery wells of a device. */
export const BATTERY_WELLS = [1, 2] as const;

/** A battery well, 1 or 2. */
export type BatteryWell = (typeof BATTERY_WELLS)[number];

/** What the next shock advisory analysis may be told to decide. */
export const DECISION_CHOICES = ["auto", "shock", "noShock"] as const;

/** A choice for the next decision. */
export type DecisionChoice = (typeof DECISION_CHOICES)[number];

/**
 * The command that sets the charge of a battery from what the instructor typed.
 *
 * @param deviceInstanceId - The device whose battery changes.
 * @param well - The battery well.
 * @param text - A number from 0 to 100, as typed.
 * @returns The command, or `undefined` when the text is empty or not a charge from 0 to 100.
 */
export function batteryLevelCommand(
  deviceInstanceId: DeviceInstanceId,
  well: BatteryWell,
  text: string,
): InstructorCommand | undefined {
  if (text.trim() === "") {
    return undefined;
  }
  const level = BatteryLevelPercentSchema.safeParse(Number(text));
  return level.success
    ? { type: "setBattery", deviceInstanceId, well, levelPercent: level.data }
    : undefined;
}

/** The command that takes the battery out of a well. */
export function batteryRemoveCommand(
  deviceInstanceId: DeviceInstanceId,
  well: BatteryWell,
): InstructorCommand {
  return { type: "setBattery", deviceInstanceId, well, levelPercent: "absent" };
}

/** The command that connects or disconnects the auxiliary power of a device. */
export function auxPowerCommand(
  deviceInstanceId: DeviceInstanceId,
  on: boolean,
): InstructorCommand {
  return { type: "setAuxPower", deviceInstanceId, on };
}

/** The command that connects the therapy cable of a device, or makes it faulty. */
export function therapyCableCommand(
  deviceInstanceId: DeviceInstanceId,
  connected: boolean,
): InstructorCommand {
  return { type: "setTherapyCable", deviceInstanceId, connected };
}

/** The command that tells the next shock advisory analysis what to decide. */
export function decisionCommand(decision: DecisionChoice): InstructorCommand {
  return { type: "setNextAnalysisOverride", decision };
}

/** Reads a choice for the next decision from the value of a select; `undefined` for any other text. */
export function parseDecisionChoice(value: string | undefined): DecisionChoice | undefined {
  return DECISION_CHOICES.find((choice) => choice === value);
}

/** The first eight characters of an instance ID, enough to tell the devices of a session apart. */
export function shortInstanceId(deviceInstanceId: DeviceInstanceId): string {
  return deviceInstanceId.slice(0, 8);
}

/**
 * Picks the device the controls act on: the chosen one while it is still in the session, else
 * the first device of the session.
 *
 * @param devices - The devices of the session.
 * @param chosen - The instance the instructor chose, if any.
 * @returns The device, or `undefined` when the session has none.
 */
export function selectedDevice(
  devices: readonly SessionDevice[],
  chosen: DeviceInstanceId | undefined,
): SessionDevice | undefined {
  return devices.find((device) => device.deviceInstanceId === chosen) ?? devices[0];
}
