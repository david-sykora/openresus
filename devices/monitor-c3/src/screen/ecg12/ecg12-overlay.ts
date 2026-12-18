import { sweepPeriodMs, sweepSpeedPxPerMs } from "@openresus/device-sdk/sweep";
import type { SweepConfig } from "@openresus/device-sdk/sweep";
import type { DashedInterval } from "@openresus/device-sdk/twelve-lead";

import { ECG12_DOT_PITCH_PX, ECG12_DOT_PX } from "./ecg12-layout.js";

/** A run of pixel columns: the screen x of the first column and the number of columns. */
export interface ColumnRun {
  readonly x: number;
  readonly width: number;
}

/** What turns the solid line of a stretch without signal into dots (C3-L12-019). */
export interface NoSignalRuns {
  /** The columns where the line is covered in the cell colour. */
  readonly cover: readonly ColumnRun[];
  /** The dots: 2 px on, 2 px off on the grid of the sweep, counted from its origin. */
  readonly dots: readonly ColumnRun[];
}

/** The screen reads the clock every 100 ms; the cover reaches this far ahead of the clock it read, so no solid stub is left at the write point. */
export const COVER_AHEAD_MS = 100;

/** A run while it grows. */
interface GrowingRun {
  readonly x: number;
  width: number;
}

/** The unwrapped distance in px the write point has travelled at a time. */
function travelled(sweep: SweepConfig, timeMs: number): number {
  return (timeMs - sweep.originMs) * sweepSpeedPxPerMs(sweep);
}

/** How long a trace stays on the sweep before the erase gap removes it (as `visibleMarkerX`). */
export function erasedAfterMs(sweep: SweepConfig): number {
  return sweepPeriodMs(sweep) - (sweep.eraseGapPx + sweep.lineWidth) / sweepSpeedPxPerMs(sweep);
}

/** Runs of neighbouring columns (unwrapped, whole) as screen columns, split where the sweep wraps. */
function runsOf(sweep: SweepConfig, columns: readonly number[]): readonly ColumnRun[] {
  const { x: left, width } = sweep.rect;
  const runs: GrowingRun[] = [];
  let previous: number | undefined;
  for (const column of columns) {
    const local = left + (column % width);
    const last = runs.at(-1);
    if (last !== undefined && previous !== undefined && column === previous + 1 && local > last.x) {
      last.width += 1;
    } else {
      runs.push({ x: local, width: 1 });
    }
    previous = column;
  }
  return runs;
}

/** The whole columns from `first` up to but not including `end`. */
function columnsBetween(first: number, end: number): readonly number[] {
  return Array.from({ length: Math.max(0, end - first) }, (_unused, offset) => first + offset);
}

/**
 * The columns of one stretch without signal that are on the sweep at a time, as the QRS markers
 * are (`visibleMarkerX`): from the write point back to where the erase gap has cleaned the trace.
 * The dots stand on the grid of the sweep: a column is a dot when its distance from the left
 * edge of the sweep at its origin is 0 or 1 modulo 4. So a dot stays where the sweep wrote it,
 * whatever part of the stretch the caller still knows (the look-back of the history cuts the start
 * of an old stretch) and whenever the screen reads the clock.
 */
function stretchRuns(sweep: SweepConfig, stretch: DashedInterval, nowMs: number): NoSignalRuns {
  const from = Math.max(stretch.fromMs, sweep.originMs, nowMs - erasedAfterMs(sweep));
  const to = Math.min(stretch.toMs, nowMs);
  if (!(from < to)) {
    return { cover: [], dots: [] };
  }
  const first = Math.ceil(travelled(sweep, from));
  const end = Math.floor(travelled(sweep, to));
  const coverEnd = Math.ceil(travelled(sweep, Math.min(stretch.toMs, nowMs + COVER_AHEAD_MS)));
  const isDot = (column: number): boolean => column % ECG12_DOT_PITCH_PX < ECG12_DOT_PX;
  return {
    cover: runsOf(sweep, columnsBetween(Math.floor(travelled(sweep, from)), coverEnd)),
    dots: runsOf(sweep, columnsBetween(first, end).filter(isDot)),
  };
}

/**
 * The runs that turn the stretches without signal of a cell into the no-signal line on the sweep
 * (C3-L12-019, OQ-847). The sweep draws a solid line on the baseline there (the sampler returns 0);
 * the overlay covers it in the cell colour and draws the dots over the cover. Like the QRS markers
 * it is a function of the clock, so a redraw gives the same picture.
 *
 * @param sweep - The sweep of the cell.
 * @param stretches - The periods without signal.
 * @param nowMs - The time now on the injected clock.
 * @returns The cover and the dots.
 */
export function noSignalRuns(
  sweep: SweepConfig,
  stretches: readonly DashedInterval[],
  nowMs: number,
): NoSignalRuns {
  const runs = stretches.map((stretch) => stretchRuns(sweep, stretch, nowMs));
  return { cover: runs.flatMap((entry) => entry.cover), dots: runs.flatMap((entry) => entry.dots) };
}
