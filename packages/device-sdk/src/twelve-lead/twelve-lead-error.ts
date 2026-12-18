import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of a {@link TwelveLeadError}.
 *
 * - `INVALID_RETENTION`: a signal history was asked to keep less than 60 000 ms.
 * - `WINDOW_NOT_COVERED`: the history does not cover the window that was asked to be frozen (it
 *   starts later, or the start was pruned).
 * - `INVALID_RANGE`: a re-sampling request is not a finite, non-empty range inside the signal's window at a positive rate.
 */
export type TwelveLeadErrorCode = "INVALID_RETENTION" | "WINDOW_NOT_COVERED" | "INVALID_RANGE";

/** Error of the 12-lead module. Branch on {@link TwelveLeadError.code}, never on the message. */
export class TwelveLeadError extends AppError<TwelveLeadErrorCode> {}
