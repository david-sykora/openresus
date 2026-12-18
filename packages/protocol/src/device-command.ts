import { z } from "zod";

import {
  MonitorB8DeviceCommandSchema,
  MonitorC3DeviceCommandSchema,
  MonitorD3DeviceCommandSchema,
  MonitorG1DeviceCommandSchema,
  MonitorL15DeviceCommandSchema,
} from "./devices/index.js";

import type { DeviceId } from "./identifiers.js";

/**
 * Registry of the device command schema of every device model (ADR 0012). The server sends a
 * device only the commands of its own model, and the session client of a device validates
 * `device:command` with the schema of the model it joined as. Adding a device id without an
 * entry here does not compile.
 */
export const DEVICE_COMMAND_SCHEMAS = {
  "monitor-l15": MonitorL15DeviceCommandSchema,
  "monitor-c3": MonitorC3DeviceCommandSchema,
  "monitor-b8": MonitorB8DeviceCommandSchema,
  "monitor-d3": MonitorD3DeviceCommandSchema,
  "monitor-g1": MonitorG1DeviceCommandSchema,
} as const satisfies Readonly<Record<DeviceId, z.ZodType>>;

/** A command the server sends to a device of one model. */
export type DeviceCommandOf<TDeviceId extends DeviceId> = z.infer<
  (typeof DEVICE_COMMAND_SCHEMAS)[TDeviceId]
>;

/** A command the server sends to a device of any model. */
export type DeviceCommand = DeviceCommandOf<DeviceId>;

/** The `type` of a device command. */
export type DeviceCommandType = DeviceCommand["type"];

/**
 * The payload of the `device:command` event: a command of any model. A receiver that knows its
 * model validates with {@link deviceCommandSchemaOf} instead.
 */
export const AnyDeviceCommandSchema = z.union([
  DEVICE_COMMAND_SCHEMAS["monitor-l15"],
  DEVICE_COMMAND_SCHEMAS["monitor-c3"],
  DEVICE_COMMAND_SCHEMAS["monitor-b8"],
  DEVICE_COMMAND_SCHEMAS["monitor-d3"],
  DEVICE_COMMAND_SCHEMAS["monitor-g1"],
]);

// A map, so that a device id coming from outside is never used as a property name.
const SCHEMAS_BY_DEVICE: ReadonlyMap<string, z.ZodType<DeviceCommand>> = new Map(
  Object.entries(DEVICE_COMMAND_SCHEMAS),
);

/**
 * The device command schema of a device model.
 *
 * @param deviceId - The device model.
 * @returns The schema of the commands of the model, or `undefined` for an unknown model.
 */
export function deviceCommandSchemaOf(deviceId: string): z.ZodType<DeviceCommand> | undefined {
  return SCHEMAS_BY_DEVICE.get(deviceId);
}
