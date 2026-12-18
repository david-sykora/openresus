import { z } from "zod";

import { SetupProfileIdSchema } from "../../catalogue-ids.js";
import {
  MAX_PACING_RATE_PPM,
  MAX_SHOCK_NUMBER,
  MIN_PACING_RATE_PPM,
  PacerPauseKindSchema,
} from "../../device-action.js";
import { BatteryLevelPercentSchema } from "../../instructor-command.js";
import { C3_ENERGIES_J, C3_NIBP_INTERVALS_MIN } from "./setup-values.js";

/** Highest pacing current of MonitorC3 in milliamperes (C3-SET-116). */
export const MONITOR_C3_MAX_PACING_CURRENT_MA = 150;

/** Lowest selectable energy in joules, from the energy list. */
const LOWEST_ENERGY_J = C3_ENERGIES_J[0];

/** Highest selectable energy in joules, from the energy list. */
const HIGHEST_ENERGY_J = C3_ENERGIES_J[C3_ENERGIES_J.length - 1] ?? LOWEST_ENERGY_J;

/**
 * Operating mode of a powered MonitorC3: `monitoring`, `aed` (AED mode), `manual` (manual
 * defibrillation) or `pacer` (pacer mode).
 */
export const MonitorC3ModeSchema = z.enum(["monitoring", "aed", "manual", "pacer"]);

/**
 * What the three battery slots of a MonitorC3 hold, each a charge in percent (%, 0 to 100) or
 * `"absent"` (C3-PWR-040): slot 1 is the display module, slot 2 the patient module and slot 3 the
 * therapy module.
 */
export const MonitorC3BatteriesSchema = z.strictObject({
  /** Slot 1, the display module. */
  slot1: BatteryLevelPercentSchema,
  /** Slot 2, the patient module. */
  slot2: BatteryLevelPercentSchema,
  /** Slot 3, the therapy module. */
  slot3: BatteryLevelPercentSchema,
});

/** How shocks are synchronised: not at all (`async`), on a QRS (`sync`) or automatically (`autoSync`). */
export const MonitorC3SyncSchema = z.enum(["async", "sync", "autoSync"]);

/** Pacer of a MonitorC3 as the status reports it (C3-PAC-097 to C3-PAC-099). */
export const MonitorC3PacerStatusSchema = z.strictObject({
  /** Whether the pacer is on: a set intensity above 0 mA. */
  on: z.boolean(),
  /** Set pacing rate in pulses per minute (ppm), 30 to 300. */
  rateBpm: z.int().min(MIN_PACING_RATE_PPM).max(MAX_PACING_RATE_PPM),
  /** Set pacing current in milliamperes (mA), 0 to 150. */
  currentMa: z.int().min(0).max(MONITOR_C3_MAX_PACING_CURRENT_MA),
  /** `fix` paces at the set rate; `demand` inhibits pulses on sensed beats. */
  mode: z.enum(["fix", "demand"]),
  /** Whether OVERDRIVE is selected. */
  overdrive: z.boolean(),
  /** Whether the pacer is active but does not stimulate. */
  paused: z.boolean(),
  /** What the pause does; absent while not paused. A MonitorC3 pause is `stopped`. */
  pauseKind: PacerPauseKindSchema.optional(),
});

/** NIBP interval in minutes (C3-SET-070) or `null` for none. */
export const MonitorC3NibpIntervalMinSchema = z.union([z.literal(C3_NIBP_INTERVALS_MIN), z.null()]);

/** NIBP of a MonitorC3 as the status reports it. */
export const MonitorC3NibpStatusSchema = z.strictObject({
  /** Whether a measurement is running. */
  measuring: z.boolean(),
  /** Interval between automatic measurements in minutes; `null` is none. */
  intervalMin: MonitorC3NibpIntervalMinSchema,
});

/**
 * Status a MonitorC3 reports (C3-PWR-065): whether the device is powered, the active and the
 * pending setup profile, the three battery slots and mains at all times, and while powered the
 * mode, the selected energy, the shock count, the synchronisation, the pacer and NIBP.
 */
export const MonitorC3StatusSchema = z.strictObject({
  /** Whether the device is on. */
  powered: z.boolean(),
  /** Id of the setup profile that is active. */
  setupProfileId: SetupProfileIdSchema,
  /** Id of a profile waiting for the next power-on; absent when none is waiting. */
  pendingSetupProfileId: SetupProfileIdSchema.optional(),
  /** Content of the three battery slots; always present. */
  batteries: MonitorC3BatteriesSchema,
  /** Whether external power is connected; always present. */
  mains: z.boolean(),
  /** Operating mode; absent while the device is off. */
  mode: MonitorC3ModeSchema.optional(),
  /** Selected energy in joules (2 to 200); absent while the device is off or no energy is selected. */
  selectedEnergyJ: z.int().min(LOWEST_ENERGY_J).max(HIGHEST_ENERGY_J).optional(),
  /** Shocks delivered in the current mission, 0 to 999. Absent while the device is off. */
  shockCount: z.int().min(0).max(MAX_SHOCK_NUMBER).optional(),
  /** How shocks are synchronised. Absent while the device is off. */
  sync: MonitorC3SyncSchema.optional(),
  /** The pacer. Absent while the device is off. */
  pacer: MonitorC3PacerStatusSchema.optional(),
  /** NIBP: whether it is measuring and the interval. Absent while the device is off. */
  nibp: MonitorC3NibpStatusSchema.optional(),
});

/** Operating mode of a powered MonitorC3. */
export type MonitorC3Mode = z.infer<typeof MonitorC3ModeSchema>;

/** Content of the three battery slots of a MonitorC3. */
export type MonitorC3Batteries = z.infer<typeof MonitorC3BatteriesSchema>;

/** Synchronisation as the MonitorC3 status reports it. */
export type MonitorC3Sync = z.infer<typeof MonitorC3SyncSchema>;

/** Pacer part of the status of a MonitorC3. */
export type MonitorC3PacerStatus = z.infer<typeof MonitorC3PacerStatusSchema>;

/** NIBP part of the status of a MonitorC3. */
export type MonitorC3NibpStatus = z.infer<typeof MonitorC3NibpStatusSchema>;

/** Status of a MonitorC3. */
export type MonitorC3Status = z.infer<typeof MonitorC3StatusSchema>;
