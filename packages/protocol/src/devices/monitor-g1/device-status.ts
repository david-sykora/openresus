import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import { MAX_SHOCK_NUMBER } from "../../device-action.js";
import {
  G1_ENERGIES_J,
  MONITOR_G1_MAX_PACING_CURRENT_MA,
  MONITOR_G1_MAX_PACING_RATE_PPM,
  MONITOR_G1_MIN_PACING_RATE_PPM,
} from "./setup-values.js";

/** Synchronisation of a MonitorG1 as the status reports it: on or off (G1-PLT-030). */
export const MonitorG1SyncSchema = z.strictObject({
  /** Whether SYNC is on. */
  on: z.boolean(),
});

/** Pacer of a MonitorG1 as the status reports it (G1-PLT-030): demand mode, never paused. */
export const MonitorG1PacerStatusSchema = z.strictObject({
  /** Whether pacing is on. */
  on: z.boolean(),
  /** Set pacing rate in pulses per minute (ppm), 30 to 180. */
  rateBpm: z.int().min(MONITOR_G1_MIN_PACING_RATE_PPM).max(MONITOR_G1_MAX_PACING_RATE_PPM),
  /** Set pacing current in milliamperes (mA), 0 to 200. */
  currentMa: z.int().min(0).max(MONITOR_G1_MAX_PACING_CURRENT_MA),
  /** The mode: the pacer inhibits pulses on sensed beats. */
  mode: z.literal("demand"),
  /** The pacer is never paused. */
  paused: z.literal(false),
});

/** NIBP of a MonitorG1 as the status reports it: measured on demand only, so no interval (G1-PLT-030). */
export const MonitorG1NibpStatusSchema = z.strictObject({
  /** Whether a measurement is running: the phases `inflating` and `deflating` (G1-PLT-034). */
  measuring: z.boolean(),
});

/**
 * Status a MonitorG1 reports (G1-PLT-030): whether the device is powered (always true once it has
 * joined), the setup profile, the selected energy, the shock count, SYNC, the pacer and NIBP. There
 * is no battery, mains, mode or knob field, and the model never reports a pending profile.
 */
export const MonitorG1StatusSchema = z.strictObject({
  /** Whether the device is on. */
  powered: z.boolean(),
  /** Id of the setup profile that is active. */
  setupProfileId: SetupProfileIdSchema,
  /** Id of a profile waiting for the next power-on; the model never sets it (G1-SET-004). */
  pendingSetupProfileId: SetupProfileIdSchema.optional(),
  /** Selected energy in joules, one of the eight energies. */
  selectedEnergyJ: z.literal(G1_ENERGIES_J),
  /** Shocks delivered since the device started, 0 to 999. */
  shockCount: z.int().min(0).max(MAX_SHOCK_NUMBER),
  /** SYNC. */
  sync: MonitorG1SyncSchema,
  /** The pacer. */
  pacer: MonitorG1PacerStatusSchema,
  /** NIBP: whether it is measuring. */
  nibp: MonitorG1NibpStatusSchema,
});

/** SYNC part of the status of a MonitorG1. */
export type MonitorG1Sync = z.infer<typeof MonitorG1SyncSchema>;

/** Pacer part of the status of a MonitorG1. */
export type MonitorG1PacerStatus = z.infer<typeof MonitorG1PacerStatusSchema>;

/** NIBP part of the status of a MonitorG1. */
export type MonitorG1NibpStatus = z.infer<typeof MonitorG1NibpStatusSchema>;

/** Status of a MonitorG1. */
export type MonitorG1Status = z.infer<typeof MonitorG1StatusSchema>;
