/** A restart less than this long after a mains loss keeps the settings in force (B8-PWR-045). */
export const RETENTION_LIMIT_MS = 15 * 60 * 1000;

/**
 * Whether a restart keeps the settings that were in force before the mains loss (PW13, PW14).
 *
 * @param lossAtMs - The session time of the loss.
 * @param nowMs - The session time of the restart.
 * @returns `true` below 15 min, `false` at 15 min and above.
 */
export function keepsSettings(lossAtMs: number, nowMs: number): boolean {
  return nowMs - lossAtMs < RETENTION_LIMIT_MS;
}
