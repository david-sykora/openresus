import { AppError } from "./app-error.js";

/**
 * Machine-readable reason of a {@link KernelError}.
 *
 * - `INVALID_DELAY`: a timer delay, interval period or time step is negative,
 *   not finite, or (for intervals) zero.
 * - `INVALID_TIME`: a clock start or target time is not finite, or lies in the past.
 * - `INVALID_SEED`: an RNG seed is not a finite integer.
 * - `INVALID_RANGE`: a numeric argument of an RNG method is outside its allowed range.
 * - `EMPTY_CHOICE`: `Rng.pick` was called with an empty list.
 * - `TIMER_LIMIT_EXCEEDED`: `FakeClock.runAll` fired more timers than allowed.
 * - `REENTRANT_ADVANCE`: `FakeClock.advanceBy`, `advanceTo` or `runAll` was
 *   called from inside a timer callback of the same clock.
 */
export type KernelErrorCode =
  | "INVALID_DELAY"
  | "INVALID_TIME"
  | "INVALID_SEED"
  | "INVALID_RANGE"
  | "EMPTY_CHOICE"
  | "TIMER_LIMIT_EXCEEDED"
  | "REENTRANT_ADVANCE";

/**
 * Error thrown by every kernel primitive when it is used incorrectly.
 *
 * Branch on {@link KernelError.code}, never on the message text.
 */
export class KernelError extends AppError<KernelErrorCode> {}
