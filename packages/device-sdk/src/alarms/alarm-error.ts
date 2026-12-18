import { AppError } from "@openresus/kernel";

/**
 * Machine-readable reason of an {@link AlarmError}.
 *
 * - `INVALID_ONSET_DELAY`: an alarm definition has an onset delay below 0 ms.
 * - `INVALID_BLINK`: a blink pattern has an on time of 0 ms or less, or an off time below 0 ms.
 * - `INVALID_PAUSE`: an audio pause has a duration of 0 ms or less.
 */
export type AlarmErrorCode = "INVALID_ONSET_DELAY" | "INVALID_BLINK" | "INVALID_PAUSE";

/** Error of the alarm building blocks. Branch on {@link AlarmError.code}, never on the message. */
export class AlarmError extends AppError<AlarmErrorCode> {}
