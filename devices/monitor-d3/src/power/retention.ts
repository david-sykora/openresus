import { RETENTION_LIMIT_MS } from "./timeline.js";

/**
 * Whether a restart after a loss of power keeps the settings in force at the loss (D3-PWR-034, the
 * guard `recent` of 03).
 *
 * @param lossAtMs - The session time of the loss.
 * @param nowMs - The session time of the restart.
 * @returns `true` below 60 s (59.999 s keeps them), `false` from 60.000 s on.
 */
export function keepsSettings(lossAtMs: number, nowMs: number): boolean {
  return nowMs - lossAtMs < RETENTION_LIMIT_MS;
}
