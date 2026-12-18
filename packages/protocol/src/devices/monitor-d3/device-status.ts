import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import { MAX_SHOCK_NUMBER } from "../../device-action.js";
import { BatteryLevelPercentSchema } from "../../instructor-command.js";
import {
  D3_ENERGIES_J,
  D3NibpIntervalMinSchema,
  MONITOR_D3_MAX_PACING_CURRENT_MA,
  MONITOR_D3_MAX_PACING_RATE_PPM,
  MONITOR_D3_MIN_PACING_RATE_PPM,
} from "./setup-values.js";

/**
 * Operating mode of a powered MonitorD3, the position of its mode knob (D3 MD-4): `monitor`,
 * `manual` (Manual Defib), `pacer` or `aed`.
 */
export const MonitorD3ModeSchema = z.enum(["monitor", "manual", "pacer", "aed"]);

/** What the one battery slot of a MonitorD3 holds: a charge in percent (%, 0 to 100) or `"absent"` (D3-PWR-040). */
export const MonitorD3BatteriesSchema = z.strictObject({
  /** Slot 1, the only battery. */
  slot1: BatteryLevelPercentSchema,
});

/** Synchronisation of a MonitorD3 as the status reports it: on or off (D3 MD-13, no mode). */
export const MonitorD3SyncSchema = z.strictObject({
  /** Whether Sync is on. */
  on: z.boolean(),
});

/** Pacer of a MonitorD3 as the status reports it (D3 MD-14). */
export const MonitorD3PacerStatusSchema = z.strictObject({
  /** Whether the pacer is on: pacing, at any output from 0 mA up (D3-PAC-029). */
  on: z.boolean(),
  /** Set pacing rate in pulses per minute (ppm), 30 to 210. */
  rateBpm: z.int().min(MONITOR_D3_MIN_PACING_RATE_PPM).max(MONITOR_D3_MAX_PACING_RATE_PPM),
  /** Set pacing current in milliamperes (mA), 0 to 200. */
  currentMa: z.int().min(0).max(MONITOR_D3_MAX_PACING_CURRENT_MA),
  /** `fixed` paces at the set rate; `demand` inhibits pulses on sensed beats. */
  mode: z.enum(["demand", "fixed"]),
  /** Whether the pacer is active but does not stimulate at the full rate. */
  paused: z.boolean(),
  /** What the pause does; absent while not paused. A MonitorD3 pause is the 4:1 key, `quarterRate`. */
  pauseKind: z.literal("quarterRate").optional(),
});

/** NIBP interval in minutes (D3-SET-140) or `null` for manual. */
export const MonitorD3NibpIntervalMinSchema = z.union([D3NibpIntervalMinSchema, z.null()]);

/** NIBP of a MonitorD3 as the status reports it. */
export const MonitorD3NibpStatusSchema = z.strictObject({
  /** Whether a measurement is running. */
  measuring: z.boolean(),
  /** Interval between automatic measurements in minutes; `null` is manual. */
  intervalMin: MonitorD3NibpIntervalMinSchema,
});

/**
 * Status a MonitorD3 reports (D3-PWR-094): whether the device is powered, the active and the
 * pending setup profile, the battery slot and mains at all times, and while powered the mode, the
 * selected energy, the shock count, the synchronisation, the pacer and NIBP. Which mode fills which
 * optional field is decided by the device behaviour; the schema only allows them.
 */
export const MonitorD3StatusSchema = z.strictObject({
  /** Whether the device is on. */
  powered: z.boolean(),
  /** Id of the setup profile that is active. */
  setupProfileId: SetupProfileIdSchema,
  /** Id of a profile waiting for the next power-on; absent when none is waiting. */
  pendingSetupProfileId: SetupProfileIdSchema.optional(),
  /** Content of the battery slot; always present. */
  batteries: MonitorD3BatteriesSchema,
  /** Whether mains power is connected; always present. */
  mains: z.boolean(),
  /** Operating mode; absent while the device is off. */
  mode: MonitorD3ModeSchema.optional(),
  /** Selected energy in joules, one of the energy list; absent while the device is off or no energy is selected. */
  selectedEnergyJ: z.literal(D3_ENERGIES_J).optional(),
  /** Shocks delivered in the current mission, 0 to 999. Absent while the device is off. */
  shockCount: z.int().min(0).max(MAX_SHOCK_NUMBER).optional(),
  /** Synchronisation. Absent while the device is off. */
  sync: MonitorD3SyncSchema.optional(),
  /** The pacer. Absent while the device is off. */
  pacer: MonitorD3PacerStatusSchema.optional(),
  /** NIBP: whether it is measuring and the interval. Absent while the device is off. */
  nibp: MonitorD3NibpStatusSchema.optional(),
});

/** Operating mode of a powered MonitorD3. */
export type MonitorD3Mode = z.infer<typeof MonitorD3ModeSchema>;

/** Content of the battery slot of a MonitorD3. */
export type MonitorD3Batteries = z.infer<typeof MonitorD3BatteriesSchema>;

/** Synchronisation part of the status of a MonitorD3. */
export type MonitorD3Sync = z.infer<typeof MonitorD3SyncSchema>;

/** Pacer part of the status of a MonitorD3. */
export type MonitorD3PacerStatus = z.infer<typeof MonitorD3PacerStatusSchema>;

/** NIBP part of the status of a MonitorD3. */
export type MonitorD3NibpStatus = z.infer<typeof MonitorD3NibpStatusSchema>;

/** Status of a MonitorD3. */
export type MonitorD3Status = z.infer<typeof MonitorD3StatusSchema>;
