import { resampleSignal } from "@openresus/device-sdk/twelve-lead";
import type { TwelveLeadSignal } from "@openresus/device-sdk/twelve-lead";
import { ECG_LEADS, ECG_SAMPLE_RATE_HZ } from "@openresus/waveforms";

import { MS_PER_SECOND } from "./time-of-day.js";
import {
  BASELINE_FROM_TOP,
  COLUMN_SECONDS,
  PX_PER_MV,
  ROW_SECONDS,
  TRACE_CELLS,
} from "./twelve-lead-layout.js";
import { STEP_MS } from "./twelve-lead-source.js";
import { inPeriods } from "./twelve-lead-sweep.js";

import type { TraceCell } from "./twelve-lead-layout.js";

/** The 10 s of a record at the rate of the traces (B8-L12-008, B8-L12-017). */
const WINDOW_SAMPLES = ROW_SECONDS * ECG_SAMPLE_RATE_HZ;

/** One trace of the still picture: its cell and the `points` of its polyline in screen px. */
export interface FrozenTrace {
  readonly cell: TraceCell;
  readonly points: string;
}

/** Whether two cells are the same place of the grid. */
function isSameCell(cell: TraceCell, other: TraceCell | undefined): boolean {
  return cell.kind === other?.kind && cell.row === other.row && cell.column === other.column;
}

/** The y of a value in a cell: 1 mV is 34 px up from the baseline, kept inside the cell (B8-L12-008). */
function yOf(cell: TraceCell, millivolts: number): number {
  const raw = BASELINE_FROM_TOP - millivolts * PX_PER_MV;
  return cell.box.top + Math.min(Math.max(raw, 0), cell.box.height - 1);
}

/** The time in the window at which a cell starts: a column of 2.5 s starts at its place, a rhythm row at the start (B8-L12-008). */
function cellStartMs(cell: TraceCell): number {
  return cell.kind === "cell" ? cell.column * COLUMN_SECONDS * MS_PER_SECOND : 0;
}

/**
 * The still picture of a signal in the layout of the grid (B8-L12-008, B8-L12-017): each cell shows
 * its 2.5 s of the window and each rhythm row the 10 s, with the sample of the middle of each pixel
 * column; a stretch in which the lead was not usable is the flat line (B8-ECG-018).
 *
 * @param signal - The frozen signal; its window is 10 s long.
 * @param windowStartMs - The session time at which the window starts.
 * @param skip - A cell that is not drawn: the live cell of lead `I` during the analysis (B8-L12-015).
 * @returns One polyline per trace, cells first.
 */
export function frozenTracesOf(
  signal: TwelveLeadSignal,
  windowStartMs: number,
  skip?: TraceCell,
): readonly FrozenTrace[] {
  const drawn = resampleSignal(signal, {
    t0Ms: windowStartMs,
    count: WINDOW_SAMPLES,
    sampleRateHz: ECG_SAMPLE_RATE_HZ,
  });
  return TRACE_CELLS.filter((cell) => !isSameCell(cell, skip)).map((cell): FrozenTrace => {
    const lead = drawn.leads.at(ECG_LEADS.indexOf(cell.lead));
    const points = Array.from({ length: cell.box.width }, (_unused, column) => {
      const timeMs = cellStartMs(cell) + ((column + 0.5) / cell.box.width) * cell.spanMs;
      const index = Math.min(Math.floor(timeMs / STEP_MS), WINDOW_SAMPLES - 1);
      const flat = inPeriods(lead?.dashed ?? [], windowStartMs + index * STEP_MS);
      const value = flat ? 0 : (lead?.samples.at(index) ?? 0);
      return `${String(cell.box.left + column + 0.5)},${String(yOf(cell, value))}`;
    });
    return { cell, points: points.join(" ") };
  });
}
