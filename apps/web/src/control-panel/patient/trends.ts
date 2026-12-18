import type { PatientTrends, TrendVital } from "@openresus/protocol";

/** Remaining trend time for one vital, or `undefined` when none is running. */
export interface TrendRemaining {
  readonly to: number;
  readonly remainingMs: number;
}

/**
 * Finds a running trend for a vital and the time left.
 *
 * @param trends - Latest `patient:trends`, or undefined.
 * @param vital - Vital key of the tile.
 * @param nowMs - Session time from the injected clock.
 */
export function trendForVital(
  trends: PatientTrends | undefined,
  vital: TrendVital,
  nowMs: number,
): TrendRemaining | undefined {
  const entry = trends?.trends.find((item) => item.vital === vital);
  if (entry === undefined) {
    return undefined;
  }
  const remainingMs = Math.max(0, entry.endsAtMs - nowMs);
  if (remainingMs === 0 && entry.endsAtMs < nowMs) {
    return undefined;
  }
  return { to: entry.to, remainingMs };
}

/**
 * Formats remaining milliseconds as `M:SS`.
 *
 * @param remainingMs - Milliseconds left.
 */
export function formatTrendClock(remainingMs: number): string {
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes)}:${String(seconds).padStart(2, "0")}`;
}
