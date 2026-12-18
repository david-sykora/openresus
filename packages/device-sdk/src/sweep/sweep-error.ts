import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link SweepError}.
 *
 * - `INVALID_CONFIG`: a sweep configuration value is out of range.
 * - `INVALID_TIME`: a time given to the planner is not a finite number.
 * - `INVALID_SAMPLES`: the sample function returned the wrong number of values or a value that is not finite.
 * - `INVALID_SCALE`: a size or a scale factor of the canvas backing store is not positive and finite.
 * - `INVALID_MARKER`: the marker source returned a marker that is malformed, outside the asked range or too wide for the erase gap.
 * - `CONTEXT_UNAVAILABLE`: the browser gave no 2D drawing context for the canvas.
 */
export type SweepErrorCode =
  | "INVALID_CONFIG"
  | "INVALID_TIME"
  | "INVALID_SAMPLES"
  | "INVALID_SCALE"
  | "INVALID_MARKER"
  | "CONTEXT_UNAVAILABLE";

/**
 * Error thrown by the sweep planner and `SweepCanvas` when they are used
 * incorrectly or fed bad data.
 *
 * Extends the kernel's `AppError` (TS-21). Branch on {@link SweepError.code},
 * never on the message text.
 */
export class SweepError extends AppError<SweepErrorCode> {}
