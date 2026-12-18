import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link WaveformError}.
 *
 * - `UNKNOWN_GENERATOR`: the generator id is not one of the catalogue's generators.
 * - `INVALID_GENERATOR_PARAMS`: the parameters of a generator violate its schema.
 * - `INVALID_RATE`: the rhythm has no usable rate for a generator that needs one
 *   (missing, zero or negative).
 * - `INVALID_TIMING`: the rate and parameters give beats closer together than the
 *   physiological minimum, or a conduction cycle that cannot be built.
 * - `INVALID_WINDOW`: the time window of a query is not finite, reversed or too long.
 * - `INVALID_SAMPLE_INPUT`: the input of a sampling function violates its schema (a
 *   lead that does not exist, a negative sample count, an overlay out of range) or is
 *   inconsistent (a previous rhythm that starts after the current one).
 * - `INVALID_PRESET_DATA`: the preset data of the ACS pathology (`preset-targets.json`) violates
 *   its schema.
 */
export type WaveformErrorCode =
  | "UNKNOWN_GENERATOR"
  | "INVALID_GENERATOR_PARAMS"
  | "INVALID_RATE"
  | "INVALID_TIMING"
  | "INVALID_WINDOW"
  | "INVALID_SAMPLE_INPUT"
  | "INVALID_PRESET_DATA";

/**
 * Error thrown by the waveform engine when a descriptor or a query cannot be used.
 *
 * Branch on {@link WaveformError.code}, never on the message text.
 */
export class WaveformError extends AppError<WaveformErrorCode> {}
