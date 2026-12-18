import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link PhysiologyError}.
 *
 * - `UNKNOWN_RHYTHM`: the catalogue has no rhythm with the requested id.
 * - `UNKNOWN_PRESET`: the catalogue has no preset with the requested id.
 * - `PRESET_WITHOUT_VITALS`: `applyPreset` with `vitalsOnly` for a preset that has no vitals besides the heart rate.
 * - `INVALID_TIME`: a session time is not a non-negative integer number of milliseconds.
 * - `INVALID_CATALOGUE`: the rhythm and preset data violates its schema or contradicts itself.
 */
export type PhysiologyErrorCode =
  | "UNKNOWN_RHYTHM"
  | "UNKNOWN_PRESET"
  | "PRESET_WITHOUT_VITALS"
  | "INVALID_TIME"
  | "INVALID_CATALOGUE";

/**
 * Error thrown by the patient model when a command or a time cannot be used.
 *
 * Branch on {@link PhysiologyError.code}, never on the message text.
 */
export class PhysiologyError extends AppError<PhysiologyErrorCode> {}
