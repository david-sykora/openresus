import { intervalMsOf } from "./nibp-settings.js";

import type { NibpSeries } from "./nibp-model.js";
import type { NibpInterval } from "./nibp-settings.js";

/**
 * The bookkeeping of the interval series (D3-NBP-012 to D3-NBP-014, D3-NBP-052, OQ-2437): each
 * automatic start comes one interval after the start of the previous one, counted on the session
 * clock; a start that falls into a running measurement is skipped and the series goes on.
 */

/**
 * A series that starts now.
 *
 * @param nowMs - The session time of the first start.
 * @param interval - `Interval` in force; a number of minutes.
 * @returns The series.
 */
export function startSeries(nowMs: number, interval: NibpInterval): NibpSeries | undefined {
  const intervalMs = intervalMsOf(interval);
  return intervalMs === undefined
    ? undefined
    : { lastStartAt: nowMs, dueAt: nowMs + intervalMs, pausedAt: undefined };
}

/**
 * The series after its start at the due time: counted from that time, also when the start was
 * skipped (D3-NBP-014).
 *
 * With `Manual` in force the series ends, so that no handled start can leave the same start due
 * again (D3-NBP-013).
 *
 * @param series - The series.
 * @param interval - `Interval` in force.
 * @returns The series with its next start, or `undefined` for `Manual`.
 */
export function advanceSeries(series: NibpSeries, interval: NibpInterval): NibpSeries | undefined {
  const intervalMs = intervalMsOf(interval);
  return intervalMs === undefined
    ? undefined
    : { ...series, lastStartAt: series.dueAt, dueAt: series.dueAt + intervalMs };
}

/**
 * The series after a change of `Interval` (D3-NBP-014): the next start is one new interval after
 * the start of the last automatic measurement, at once when that time has passed. `Manual` ends the
 * series (D3-NBP-013).
 *
 * @param series - The series, or `undefined`.
 * @param interval - The new `Interval`.
 * @param nowMs - The session time of the change.
 * @returns The series, or `undefined` when there is none.
 */
export function regridSeries(
  series: NibpSeries | undefined,
  interval: NibpInterval,
  nowMs: number,
): NibpSeries | undefined {
  const intervalMs = intervalMsOf(interval);
  if (series === undefined || intervalMs === undefined) {
    return undefined;
  }
  return { ...series, dueAt: Math.max(series.lastStartAt + intervalMs, nowMs) };
}

/**
 * The series paused by the entry to AED mode (D3-NBP-052): no start while paused.
 *
 * @param series - The series, or `undefined`.
 * @param nowMs - The session time of the entry.
 * @returns The paused series; a series that is paused already keeps its first time.
 */
export function pauseSeries(series: NibpSeries | undefined, nowMs: number): NibpSeries | undefined {
  return series === undefined ? undefined : { ...series, pausedAt: series.pausedAt ?? nowMs };
}

/**
 * The series on leaving AED mode (D3-NBP-052): the next start is one interval after the entry, at
 * once when that time has passed.
 *
 * @param series - The series, or `undefined`.
 * @param interval - `Interval` in force.
 * @param nowMs - The session time of leaving.
 * @returns The running series, or `undefined` when there is none.
 */
export function resumeSeries(
  series: NibpSeries | undefined,
  interval: NibpInterval,
  nowMs: number,
): NibpSeries | undefined {
  const intervalMs = intervalMsOf(interval);
  if (series === undefined || intervalMs === undefined) {
    return undefined;
  }
  if (series.pausedAt === undefined) {
    return series;
  }
  return {
    lastStartAt: series.lastStartAt,
    dueAt: Math.max(series.pausedAt + intervalMs, nowMs),
    pausedAt: undefined,
  };
}
