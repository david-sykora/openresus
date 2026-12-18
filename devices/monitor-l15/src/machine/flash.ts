/**
 * Flashing patterns of the display and the LEDs: a pattern starts with its on
 * phase at the time it began (13-statechart, "LED derivation").
 */

/**
 * Whether a flashing pattern is in its on phase.
 *
 * @param onMs - Time on in milliseconds.
 * @param offMs - Time off in milliseconds.
 * @param startedAtMs - Clock time in milliseconds when the pattern began.
 * @param nowMs - Clock time in milliseconds.
 * @returns True before the pattern began and during every on phase.
 */
export function isFlashOn(
  onMs: number,
  offMs: number,
  startedAtMs: number,
  nowMs: number,
): boolean {
  return nowMs < startedAtMs || (nowMs - startedAtMs) % (onMs + offMs) < onMs;
}
