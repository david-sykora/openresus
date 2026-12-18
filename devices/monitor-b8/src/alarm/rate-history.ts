/**
 * The displayed HR and PR over the last seconds, for the average of `Auto Limits` (B8-ALM-191,
 * OQ-1478): the history keeps the moments at which a displayed rate changed, the alarm model adds
 * one at every evaluation, and the average is the time-weighted mean of the displayed value over
 * the last {@link RATE_WINDOW_MS}.
 */

/** The window of the average of HR and PR: 10 s (B8-ALM-191). */
export const RATE_WINDOW_MS = 10_000;

/** The two rates the average is formed for. */
export type RateName = "hr" | "pr";

/** The displayed rates from one moment on; `undefined` while a rate shows dashes. */
export interface RateSample {
  readonly atMs: number;
  readonly hr: number | undefined;
  readonly pr: number | undefined;
}

/** The moments at which a displayed rate changed, oldest first. */
export interface RateHistory {
  readonly samples: readonly RateSample[];
}

/** A history without a moment: a device that has just been switched on. */
export const EMPTY_RATES: RateHistory = { samples: [] };

/**
 * Notes the displayed rates at a time. A sample is added only when a rate changed; the samples that
 * lie wholly before the window, except the last of them (it still holds the value at the start of the
 * window), are dropped.
 *
 * @param history - The history before.
 * @param nowMs - The time of the clock.
 * @param hr - The displayed HR, `undefined` for dashes.
 * @param pr - The displayed PR, `undefined` for dashes.
 * @returns The new history; the same object when nothing changed.
 */
export function recordRates(
  history: RateHistory,
  nowMs: number,
  hr: number | undefined,
  pr: number | undefined,
): RateHistory {
  const last = history.samples.at(-1);
  if (last?.hr === hr && last?.pr === pr) {
    return history;
  }
  const kept = [...history.samples, { atMs: nowMs, hr, pr }];
  const windowStart = nowMs - RATE_WINDOW_MS;
  const firstInWindow = kept.findIndex((sample) => sample.atMs > windowStart);
  const from = firstInWindow < 1 ? 0 : firstInWindow - 1;
  return { samples: kept.slice(from) };
}

function rateOf(sample: RateSample, name: RateName): number | undefined {
  return name === "hr" ? sample.hr : sample.pr;
}

/**
 * The average of a displayed rate over the last 10 s: each value counts for as long as it was
 * displayed within the window, dashes count for nothing, and at the start (fewer than 10 s of
 * values) it is the mean of those available (OQ-1478).
 *
 * @param history - The history.
 * @param name - `hr` or `pr`.
 * @param nowMs - The time of the clock.
 * @returns The average, `undefined` when the rate shows dashes now or was never displayed in the window.
 */
export function averageRate(
  history: RateHistory,
  name: RateName,
  nowMs: number,
): number | undefined {
  const last = history.samples.at(-1);
  if (last === undefined || rateOf(last, name) === undefined) {
    return undefined;
  }
  const windowStart = nowMs - RATE_WINDOW_MS;
  let weighted = 0;
  let duration = 0;
  history.samples.forEach((sample, index) => {
    const value = rateOf(sample, name);
    const end = history.samples.at(index + 1)?.atMs ?? nowMs;
    const length = Math.min(end, nowMs) - Math.max(sample.atMs, windowStart);
    if (value !== undefined && length > 0) {
      weighted += value * length;
      duration += length;
    }
  });
  return duration > 0 ? weighted / duration : rateOf(last, name);
}
