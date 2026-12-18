import {
  COLUMN_MARK_MM,
  PX_PER_MM,
  calibrationPath,
  columnMarkXs,
  gridPaths,
  ROW_COUNT,
  ROW_PITCH_MM,
  rowBaselineY,
  sampleX,
  sheetCells,
  splitCell,
  tracePath,
} from "./sheet-geometry.js";

import type { ResampledSignal } from "./resample.js";
import type { GridPaths, SheetCell } from "./sheet-geometry.js";

/** A dashed baseline in px from the top left corner of the sheet. */
export interface DashedLine {
  readonly x1: number;
  readonly x2: number;
  readonly y: number;
}

/** A vertical mark between two columns. */
export interface ColumnMark {
  readonly x: number;
  readonly y1: number;
  readonly y2: number;
}

/** What one cell shows. */
export interface CellDrawing {
  /** The lead name for the label. */
  readonly lead: string;
  /** The row of the cell. */
  readonly row: number;
  /** Where the label is, in px from the top left corner of the sheet. */
  readonly labelX: number;
  readonly labelY: number;
  /** The paths of the stretches of the trace. */
  readonly traces: readonly string[];
  /** The dashed baselines of the stretches where the lead was unusable (TL-08). */
  readonly dashes: readonly DashedLine[];
}

/** Everything the sheet draws below its header, as plain data. */
export interface SheetDrawing {
  /** The grid lines. */
  readonly grid: GridPaths;
  /** The cells with their traces. */
  readonly cells: readonly CellDrawing[];
  /** The calibration pulse paths, one per row. */
  readonly calibrations: readonly string[];
  /** The marks between the columns of the three cell rows. */
  readonly columnMarks: readonly ColumnMark[];
}

/** Distance of a lead label from the left edge of its cell and from the top edge of its row, in px. */
const LABEL_INSET_X = 8;
const LABEL_BASELINE_FROM_ROW_TOP = 26;

function cellDrawing(cell: SheetCell, resampled: ResampledSignal): CellDrawing {
  const drawn = resampled.leads.find((item) => item.lead === cell.lead);
  const samples = drawn?.samples ?? new Float32Array(0);
  const runs = splitCell(cell, drawn?.dashed ?? [], resampled.t0Ms);
  const rowTop = cell.baselineY - (ROW_PITCH_MM * PX_PER_MM) / 2;
  return {
    lead: cell.lead,
    row: cell.row,
    labelX: cell.x + LABEL_INSET_X,
    labelY: rowTop + LABEL_BASELINE_FROM_ROW_TOP,
    traces: runs.traces.map((run) => tracePath(samples, cell, run)),
    dashes: runs.dashes.map((run) => ({
      x1: sampleX(cell, run.first),
      x2: sampleX(cell, run.end),
      y: cell.baselineY,
    })),
  };
}

/**
 * Lays out a re-sampled record on the sheet: the paths and lines the SVG draws (TL-04, TL-05,
 * TL-08). It depends on the signal alone, not on the device that made it (TL-10).
 *
 * @param resampled - The record's window in twelve leads at 500 Hz.
 * @returns The grid, the cells, the calibration pulses and the column marks.
 */
export function drawSheet(resampled: ResampledSignal): SheetDrawing {
  const rows = Array.from({ length: ROW_COUNT }, (_unused, row) => row);
  const markHalf = (COLUMN_MARK_MM * PX_PER_MM) / 2;
  return {
    grid: gridPaths(),
    cells: sheetCells().map((cell) => cellDrawing(cell, resampled)),
    calibrations: rows.map(calibrationPath),
    columnMarks: rows.slice(0, ROW_COUNT - 1).flatMap((row) =>
      columnMarkXs().map((x) => ({
        x,
        y1: rowBaselineY(row) - markHalf,
        y2: rowBaselineY(row) + markHalf,
      })),
    ),
  };
}
