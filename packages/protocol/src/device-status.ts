import { z } from "zod";

import { MAX_PACING_CURRENT_MA } from "./attachments.js";
import { SetupProfileIdSchema } from "./catalogue-ids.js";
import { MAX_SHOCK_NUMBER } from "./device-action.js";
import { MonitorB8StatusSchema } from "./devices/monitor-b8/device-status.js";
import { MonitorC3StatusSchema } from "./devices/monitor-c3/device-status.js";
import { MonitorD3StatusSchema } from "./devices/monitor-d3/device-status.js";
import { MonitorG1StatusSchema } from "./devices/monitor-g1/device-status.js";
import {
  MONITOR_L15_MAX_PACING_RATE_PPM,
  MONITOR_L15_MIN_PACING_RATE_PPM,
  SELECTABLE_ENERGIES_J,
} from "./devices/monitor-l15/setup-values.js";
import { DeviceInstanceIdSchema } from "./identifiers.js";

import type { DeviceId } from "./identifiers.js";

/** Highest battery charge in percent (%). */
const MAX_BATTERY_CHARGE_PERCENT = 100;

/** Lowest selectable energy in joules, from the energy list. */
const LOWEST_SELECTABLE_ENERGY_J = SELECTABLE_ENERGIES_J[0];

/** Highest selectable energy in joules, from the energy list. */
const HIGHEST_SELECTABLE_ENERGY_J =
  SELECTABLE_ENERGIES_J[SELECTABLE_ENERGIES_J.length - 1] ?? LOWEST_SELECTABLE_ENERGY_J;

/**
 * Operating mode of a powered MonitorL15: `manual` (Manual mode), `aed` (AED
 * mode), `advisory` (advisory monitoring) or `archives` (archives mode).
 *
 * `archives` is reserved: nothing reports it, because the archives mode is not built
 * (`Options / Archives...` answers "not implemented", docs/ideas.md).
 */
export const MonitorL15ModeSchema = z.enum(["manual", "aed", "advisory", "archives"]);

/**
 * What a battery well of a MonitorL15 holds: a battery with a charge level in
 * percent (`charged`, 0 to 100), a battery the device does not recognise
 * (`unrecognised`), a faulty battery (`faulty`) or nothing (`absent`).
 */
export const MonitorL15BatterySchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("charged"),
    /** Charge in percent (%), 0 to 100. */
    chargePercent: z.number().min(0).max(MAX_BATTERY_CHARGE_PERCENT),
  }),
  z.strictObject({ kind: z.literal("unrecognised") }),
  z.strictObject({ kind: z.literal("faulty") }),
  z.strictObject({ kind: z.literal("absent") }),
]);

/** The two battery wells of a MonitorL15. */
export const MonitorL15BatteriesSchema = z.strictObject({
  /** Battery well 1. */
  well1: MonitorL15BatterySchema,
  /** Battery well 2. */
  well2: MonitorL15BatterySchema,
});

/** Pacer of a MonitorL15 as the status reports it. */
export const MonitorL15PacerStatusSchema = z.strictObject({
  /** Whether the pacer is on. */
  on: z.boolean(),
  /** Set pacing rate in pulses per minute (ppm), 40 to 170. */
  rateBpm: z.int().min(MONITOR_L15_MIN_PACING_RATE_PPM).max(MONITOR_L15_MAX_PACING_RATE_PPM),
  /** Set pacing current in milliamperes (mA), 0 to 200. */
  currentMa: z.int().min(0).max(MAX_PACING_CURRENT_MA),
  /** `demand` inhibits pulses on sensed beats; `nonDemand` paces at the set rate. */
  mode: z.enum(["demand", "nonDemand"]),
  /** Whether PAUSE is held. */
  paused: z.boolean(),
});

/**
 * NIBP interval in minutes (the list of L15-SET-076) or `null` for `Off`.
 */
export const NibpIntervalMinSchema = z.union([
  z.literal(2),
  z.literal(3),
  z.literal(5),
  z.literal(10),
  z.literal(15),
  z.literal(30),
  z.literal(60),
  z.null(),
]);

/** NIBP of a MonitorL15 as the status reports it. */
export const MonitorL15NibpStatusSchema = z.strictObject({
  /** Whether a measurement is running. */
  measuring: z.boolean(),
  /** Interval between automatic measurements in minutes; `null` is `Off`. */
  intervalMin: NibpIntervalMinSchema,
});

/**
 * Status a MonitorL15 reports: whether the device is powered, which setup
 * profile is active, its mode, its battery wells, the selected energy and the
 * shock count. `mode`, `batteries`, `selectedEnergyJ` and `shockCount` are
 * absent while the device is off. `selectedEnergyJ` is also absent while no
 * energy is selected (the device has not reached a mode). `pendingSetupProfileId`
 * is absent when no profile is waiting for the next power-on. `syncOn`, `pacer` and `nibp` are
 * absent while the device is off.
 */
export const MonitorL15StatusSchema = z.strictObject({
  /** Whether the device is on. */
  powered: z.boolean(),
  /** Id of the setup profile that is active. */
  setupProfileId: SetupProfileIdSchema,
  /** Id of a profile waiting for the next power-on; absent when none is waiting. */
  pendingSetupProfileId: SetupProfileIdSchema.optional(),
  /** Operating mode; absent while the device is off. */
  mode: MonitorL15ModeSchema.optional(),
  /** Content of the two battery wells. */
  batteries: MonitorL15BatteriesSchema.optional(),
  /**
   * Selected energy in joules. Absent while the device is off or while no energy
   * is selected.
   */
  selectedEnergyJ: z
    .int()
    .min(LOWEST_SELECTABLE_ENERGY_J)
    .max(HIGHEST_SELECTABLE_ENERGY_J)
    .optional(),
  /** Shocks delivered in the current patient record, 0 to 999. Absent while the device is off. */
  shockCount: z.int().min(0).max(MAX_SHOCK_NUMBER).optional(),
  /** Whether Sync is on. Absent while the device is off. */
  syncOn: z.boolean().optional(),
  /** The pacer. Absent while the device is off. */
  pacer: MonitorL15PacerStatusSchema.optional(),
  /** NIBP: whether it is measuring and the interval. Absent while the device is off. */
  nibp: MonitorL15NibpStatusSchema.optional(),
});

/**
 * Registry of the status schema of every device model. Adding a device id
 * without an entry here does not compile.
 */
export const DEVICE_STATUS_SCHEMAS = {
  "monitor-l15": MonitorL15StatusSchema,
  "monitor-c3": MonitorC3StatusSchema,
  "monitor-b8": MonitorB8StatusSchema,
  "monitor-d3": MonitorD3StatusSchema,
  "monitor-g1": MonitorG1StatusSchema,
} as const satisfies Readonly<Record<DeviceId, z.ZodType>>;

/** Fields of the status envelope of one device model. */
export interface DeviceStatusEnvelopeFields<TDeviceId extends DeviceId, TStatus extends z.ZodType> {
  readonly deviceInstanceId: typeof DeviceInstanceIdSchema;
  readonly deviceId: z.ZodLiteral<TDeviceId>;
  readonly status: TStatus;
}

/**
 * {@link DeviceStatusEnvelopeFields} as a mapped type, so it is a valid Zod
 * object shape and the inferred type keeps its named properties.
 */
export type DeviceStatusEnvelopeShape<TDeviceId extends DeviceId, TStatus extends z.ZodType> = {
  readonly [
    TKey in keyof DeviceStatusEnvelopeFields<TDeviceId, TStatus>
  ]: DeviceStatusEnvelopeFields<TDeviceId, TStatus>[TKey];
};

/** Schema of the status envelope of one device model. */
export type DeviceStatusEnvelopeOf<
  TDeviceId extends DeviceId,
  TStatus extends z.ZodType,
> = z.ZodObject<DeviceStatusEnvelopeShape<TDeviceId, TStatus>, z.core.$strict>;

/**
 * Builds the status envelope of one device model.
 *
 * @param deviceId - The device model.
 * @param status - The model's entry of {@link DEVICE_STATUS_SCHEMAS}.
 * @returns A strict object schema `{ deviceInstanceId, deviceId, status }`.
 */
export function deviceStatusEnvelope<TDeviceId extends DeviceId, TStatus extends z.ZodType>(
  deviceId: TDeviceId,
  status: TStatus,
): DeviceStatusEnvelopeOf<TDeviceId, TStatus> {
  return z.strictObject({
    deviceInstanceId: DeviceInstanceIdSchema,
    deviceId: z.literal(deviceId),
    status,
  });
}

/**
 * A device's status together with the device it belongs to: the payload of
 * `device:status` in both directions. `status` is validated by the schema that
 * {@link DEVICE_STATUS_SCHEMAS} holds for `deviceId`.
 */
export const DeviceStatusEnvelopeSchema = z.discriminatedUnion("deviceId", [
  deviceStatusEnvelope("monitor-l15", DEVICE_STATUS_SCHEMAS["monitor-l15"]),
  deviceStatusEnvelope("monitor-c3", DEVICE_STATUS_SCHEMAS["monitor-c3"]),
  deviceStatusEnvelope("monitor-b8", DEVICE_STATUS_SCHEMAS["monitor-b8"]),
  deviceStatusEnvelope("monitor-d3", DEVICE_STATUS_SCHEMAS["monitor-d3"]),
  deviceStatusEnvelope("monitor-g1", DEVICE_STATUS_SCHEMAS["monitor-g1"]),
]);

/** Operating mode of a powered MonitorL15. */
export type MonitorL15Mode = z.infer<typeof MonitorL15ModeSchema>;

/** Content of one battery well of a MonitorL15. */
export type MonitorL15Battery = z.infer<typeof MonitorL15BatterySchema>;

/** Content of the two battery wells of a MonitorL15. */
export type MonitorL15Batteries = z.infer<typeof MonitorL15BatteriesSchema>;

/** Pacer part of the status of a MonitorL15. */
export type MonitorL15PacerStatus = z.infer<typeof MonitorL15PacerStatusSchema>;

/** NIBP part of the status of a MonitorL15. */
export type MonitorL15NibpStatus = z.infer<typeof MonitorL15NibpStatusSchema>;

/** Status of a MonitorL15. */
export type MonitorL15Status = z.infer<typeof MonitorL15StatusSchema>;

/** A device's status together with the device it belongs to. */
export type DeviceStatusEnvelope = z.infer<typeof DeviceStatusEnvelopeSchema>;
