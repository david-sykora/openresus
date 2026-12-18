/**
 * Whole milliseconds a server has been running.
 *
 * Clock readings may have a fractional part, and the result must be a
 * non-negative integer to satisfy the health response schema, so it is rounded
 * down and never below 0.
 *
 * @param startedAtMs - Clock reading when the server was created.
 * @param nowMs - Current clock reading of the same clock.
 * @returns Elapsed whole milliseconds, 0 when the clock reads earlier than the start.
 */
export function computeUptimeMs(startedAtMs: number, nowMs: number): number {
  return Math.max(0, Math.floor(nowMs - startedAtMs));
}
