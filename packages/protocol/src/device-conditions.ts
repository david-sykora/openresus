import { z } from "zod";

import { MonitorB8ConditionsSchema } from "./devices/monitor-b8/device-conditions.js";
import { MonitorC3ConditionsSchema } from "./devices/monitor-c3/device-conditions.js";
import { MonitorD3ConditionsSchema } from "./devices/monitor-d3/device-conditions.js";
import { MonitorG1ConditionsSchema } from "./devices/monitor-g1/device-conditions.js";
import { DeviceInstanceIdSchema } from "./identifiers.js";
import { BatteryLevelPercentSchema } from "./instructor-command.js";
import { NibpFailureKindSchema } from "./nibp-failure.js";

import type { DeviceId } from "./identifiers.js";

/**
 * The conditions an instructor has set for a MonitorL15: what battery well 1
 * and well 2 hold (a charge in percent or `"absent"`), whether auxiliary power
 * is connected, whether the therapy cable is connected and sound and the failure
 * the next NIBP measurement ends with. A condition the instructor never set is absent: the device keeps the value of
 * its setup profile.
 */
export const MonitorL15ConditionsSchema = z.strictObject({
  /** What battery well 1 holds. */
  well1: BatteryLevelPercentSchema.optional(),
  /** What battery well 2 holds. */
  well2: BatteryLevelPercentSchema.optional(),
  /** Whether auxiliary power is connected. */
  auxPower: z.boolean().optional(),
  /** `true` when the therapy cable is connected and sound, `false` when it is faulty. */
  therapyCable: z.boolean().optional(),
  /** The failure of the device's next completed NIBP measurement; absent when none is armed. */
  nextNibpFailure: NibpFailureKindSchema.optional(),
});

/**
 * Registry of the conditions schema of every device model. Adding a device id
 * without an entry here does not compile.
 */
export const DEVICE_CONDITION_SCHEMAS = {
  "monitor-l15": MonitorL15ConditionsSchema,
  "monitor-c3": MonitorC3ConditionsSchema,
  "monitor-b8": MonitorB8ConditionsSchema,
  "monitor-d3": MonitorD3ConditionsSchema,
  "monitor-g1": MonitorG1ConditionsSchema,
} as const satisfies Readonly<Record<DeviceId, z.ZodType>>;

/** Fields of the conditions envelope of one device model. */
export interface DeviceConditionsEnvelopeFields<
  TDeviceId extends DeviceId,
  TConditions extends z.ZodType,
> {
  readonly deviceInstanceId: typeof DeviceInstanceIdSchema;
  readonly deviceId: z.ZodLiteral<TDeviceId>;
  readonly conditions: TConditions;
}

/**
 * {@link DeviceConditionsEnvelopeFields} as a mapped type, so it is a valid Zod
 * object shape and the inferred type keeps its named properties.
 */
export type DeviceConditionsEnvelopeShape<
  TDeviceId extends DeviceId,
  TConditions extends z.ZodType,
> = {
  readonly [
    TKey in keyof DeviceConditionsEnvelopeFields<TDeviceId, TConditions>
  ]: DeviceConditionsEnvelopeFields<TDeviceId, TConditions>[TKey];
};

/** Schema of the conditions envelope of one device model. */
export type DeviceConditionsEnvelopeOf<
  TDeviceId extends DeviceId,
  TConditions extends z.ZodType,
> = z.ZodObject<DeviceConditionsEnvelopeShape<TDeviceId, TConditions>, z.core.$strict>;

/**
 * Builds the conditions envelope of one device model.
 *
 * @param deviceId - The device model.
 * @param conditions - The model's entry of {@link DEVICE_CONDITION_SCHEMAS}.
 * @returns A strict object schema `{ deviceInstanceId, deviceId, conditions }`.
 */
export function deviceConditionsEnvelope<TDeviceId extends DeviceId, TConditions extends z.ZodType>(
  deviceId: TDeviceId,
  conditions: TConditions,
): DeviceConditionsEnvelopeOf<TDeviceId, TConditions> {
  return z.strictObject({
    deviceInstanceId: DeviceInstanceIdSchema,
    deviceId: z.literal(deviceId),
    conditions,
  });
}

/**
 * The conditions an instructor set for a device, together with the device they
 * belong to: the payload of `device:conditions`. `conditions` is validated by
 * the schema that {@link DEVICE_CONDITION_SCHEMAS} holds for `deviceId`.
 */
export const DeviceConditionsEnvelopeSchema = z.discriminatedUnion("deviceId", [
  deviceConditionsEnvelope("monitor-l15", DEVICE_CONDITION_SCHEMAS["monitor-l15"]),
  deviceConditionsEnvelope("monitor-c3", DEVICE_CONDITION_SCHEMAS["monitor-c3"]),
  deviceConditionsEnvelope("monitor-b8", DEVICE_CONDITION_SCHEMAS["monitor-b8"]),
  deviceConditionsEnvelope("monitor-d3", DEVICE_CONDITION_SCHEMAS["monitor-d3"]),
  deviceConditionsEnvelope("monitor-g1", DEVICE_CONDITION_SCHEMAS["monitor-g1"]),
]);

/** Conditions an instructor set for a MonitorL15. */
export type MonitorL15Conditions = z.infer<typeof MonitorL15ConditionsSchema>;

/** The conditions of a device together with the device they belong to. */
export type DeviceConditionsEnvelope = z.infer<typeof DeviceConditionsEnvelopeSchema>;
