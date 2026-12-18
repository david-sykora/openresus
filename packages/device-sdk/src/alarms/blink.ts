import { AlarmError } from "./alarm-error.js";

/**
 * Whether a blinking pattern is in its on phase: true while
 * `(nowMs - startedAtMs) mod (onMs + offMs) < onMs`, and, like a flashing LED that has not begun,
 * true before `startedAtMs`.
 *
 * @param onMs - The time on in milliseconds; more than 0.
 * @param offMs - The time off in milliseconds; 0 or more (0 is always on).
 * @param startedAtMs - The clock time at which the pattern began with its on phase.
 * @param nowMs - The clock time.
 * @returns `true` before the pattern began and during every on phase.
 * @throws {AlarmError} `INVALID_BLINK` when `onMs` is 0 or less or `offMs` is below 0.
 */
export function blinkPhase(
  onMs: number,
  offMs: number,
  startedAtMs: number,
  nowMs: number,
): boolean {
  if (!(onMs > 0) || !(offMs >= 0)) {
    throw new AlarmError(
      "INVALID_BLINK",
      `a blink pattern needs an on time above 0 ms and an off time of 0 ms or more, got ${String(onMs)} and ${String(offMs)}`,
    );
  }
  return nowMs < startedAtMs || (nowMs - startedAtMs) % (onMs + offMs) < onMs;
}
