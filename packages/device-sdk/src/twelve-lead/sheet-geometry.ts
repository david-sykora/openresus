import type { EcgLead } from "@openresus/waveforms";

import { RECORD_SAMPLE_RATE_HZ, TWELVE_LEAD_WINDOW_MS } from "./twelve-lead-types.js";

import type { DashedInterval } from "./resample.js";

/** Stage px per millimetre of paper (TL-03). */
export const PX_PER_MM = 7;

/** Paper speed in millimetres per second (TL-05). */
export const SPEED_MM_PER_S = 25;

/** Gain in millimetres per millivolt (TL-05). */
export const GAIN_MM_PER_MV = 10;

/** Low edge of the band pass the view states in its header, in hertz (TL-06). */
export const FILTER_LOW_HZ = 0.05;

/** High edge of the band pass the view states in its header, in hertz (TL-06). */
export const FILTER_HIGH_HZ = 150;

/** Width of the sheet in millimetres: the calibration area and 10 s at 25 mm/s. */
export const SHEET_WIDTH_MM = 260;

/** Height of the header band above the grid, in millimetres. */
export const HEADER_HEIGHT_MM = 12;

/** Distance between the baselines of two rows, in millimetres (TL-05). */
export const ROW_PITCH_MM = 30;

/** Rows of the grid: three of four 2.5 s cells and the lead II strip. */
export const ROW_COUNT = 4;

/** Columns of the three cell rows. */
export const COLUMN_COUNT = 4;

/** Width of the calibration area at the start of every row, in millimetres. */
export const CALIBRATION_AREA_MM = 10;

/** Height of the sheet in millimetres. */
export const SHEET_HEIGHT_MM = HEADER_HEIGHT_MM + ROW_COUNT * ROW_PITCH_MM;

/** The least distance between the sheet and every edge of the stage, in stage px (TL-03). */
export const MIN_STAGE_MARGIN_PX = 20;

/** The leads of the three cell rows, row by row (TL-05). */
export const CELL_LEADS: readonly (readonly EcgLead[])[] = [
  ["I", "aVR", "V1", "V4"],
  ["II", "aVL", "V2", "V5"],
  ["III", "aVF", "V3", "V6"],
];

/** The lead of the rhythm strip (the fourth row). */
export const STRIP_LEAD: EcgLead = "II";

/** Height of the column marks, in millimetres. */
export const COLUMN_MARK_MM = 4;

/** Number of samples of a record: its window at the record sample rate (5 000). */
const SAMPLES_PER_RECORD = (TWELVE_LEAD_WINDOW_MS * RECORD_SAMPLE_RATE_HZ) / 1000;

/** Stage px per sample of a record (25 mm/s at 7 px per mm and 500 samples per second). */
export const PX_PER_SAMPLE = (PX_PER_MM * SPEED_MM_PER_S) / RECORD_SAMPLE_RATE_HZ;

/** A position in stage px. */
export interface SheetPoint {
  readonly x: number;
  readonly y: number;
}

/** A size in stage px. */
export interface SheetSize {
  readonly width: number;
  readonly height: number;
}

/** A rectangle in stage px. */
export interface SheetRect extends SheetPoint, SheetSize {}

/** One cell of the grid: a lead, where it is drawn and which samples of the record it shows. */
export interface SheetCell {
  /** The lead. */
  readonly lead: EcgLead;
  /** The row, 0 to 3. */
  readonly row: number;
  /** The column of the cell, 0 to 3; 0 for the strip, which spans the four columns. */
  readonly column: number;
  /** Left edge of the cell (where its trace starts) in px from the left edge of the sheet. */
  readonly x: number;
  /** The y of the baseline in px from the top edge of the sheet. */
  readonly baselineY: number;
  /** Index of the first sample the cell shows. */
  readonly firstSample: number;
  /** Index after the last sample the cell shows. */
  readonly endSample: number;
}

/** A run of samples of one cell, drawn as a trace or as a dashed line. */
export interface SampleRun {
  /** Index of the first sample. */
  readonly first: number;
  /** Index after the last sample. */
  readonly end: number;
}

/** The runs of one cell: the stretches drawn as a trace and the stretches drawn as a dashed baseline. */
export interface CellRuns {
  /** The stretches to trace, in order of time. */
  readonly traces: readonly SampleRun[];
  /** The stretches to dash, in order of time. */
  readonly dashes: readonly SampleRun[];
}

/** The path data of the grid lines. */
export interface GridPaths {
  /** The 1 mm lines. */
  readonly minor: string;
  /** The 5 mm lines. */
  readonly major: string;
}

/** The size of the sheet in stage px. */
export const SHEET_SIZE: SheetSize = {
  width: SHEET_WIDTH_MM * PX_PER_MM,
  height: SHEET_HEIGHT_MM * PX_PER_MM,
};

/**
 * Where the sheet is in a stage: centred (TL-03).
 *
 * @param stage - The size of the stage in stage px.
 * @returns The rectangle of the sheet.
 */
export function sheetPlacement(stage: SheetSize): SheetRect {
  return {
    x: (stage.width - SHEET_SIZE.width) / 2,
    y: (stage.height - SHEET_SIZE.height) / 2,
    ...SHEET_SIZE,
  };
}

/**
 * The y of the baseline of a row in px from the top edge of the sheet.
 *
 * @param row - The row, 0 to 3.
 * @returns The y.
 */
export function rowBaselineY(row: number): number {
  return (HEADER_HEIGHT_MM + row * ROW_PITCH_MM + ROW_PITCH_MM / 2) * PX_PER_MM;
}

/** The x where the traces start, in px from the left edge of the sheet. */
export const TRACE_START_X = CALIBRATION_AREA_MM * PX_PER_MM;

/**
 * The cells of the sheet: twelve cells of 2.5 s and the lead II strip of 10 s (TL-05).
 *
 * @returns The thirteen cells, row by row.
 */
export function sheetCells(): readonly SheetCell[] {
  const columnSamples = SAMPLES_PER_RECORD / COLUMN_COUNT;
  const cells = CELL_LEADS.flatMap((leads, row) =>
    leads.map((lead, column): SheetCell => ({
      lead,
      row,
      column,
      x: TRACE_START_X + column * columnSamples * PX_PER_SAMPLE,
      baselineY: rowBaselineY(row),
      firstSample: column * columnSamples,
      endSample: (column + 1) * columnSamples,
    })),
  );
  const strip: SheetCell = {
    lead: STRIP_LEAD,
    row: CELL_LEADS.length,
    column: 0,
    x: TRACE_START_X,
    baselineY: rowBaselineY(CELL_LEADS.length),
    firstSample: 0,
    endSample: SAMPLES_PER_RECORD,
  };
  return [...cells, strip];
}

/**
 * The x of the column marks, in px from the left edge of the sheet (TL-05): between the columns.
 *
 * @returns Three x values.
 */
export function columnMarkXs(): readonly number[] {
  const columnPx = (SAMPLES_PER_RECORD / COLUMN_COUNT) * PX_PER_SAMPLE;
  return Array.from(
    { length: COLUMN_COUNT - 1 },
    (_unused, index) => TRACE_START_X + (index + 1) * columnPx,
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * The path of a stretch of a trace: millivolts to px at the gain of the sheet.
 *
 * @param samples - Voltages in millivolts.
 * @param cell - The cell the stretch belongs to.
 * @param run - The samples of the stretch.
 * @returns SVG path data, or an empty string for an empty run.
 */
export function tracePath(samples: Float32Array, cell: SheetCell, run: SampleRun): string {
  const points: string[] = [];
  for (let index = run.first; index < run.end; index += 1) {
    const x = round(cell.x + (index - cell.firstSample) * PX_PER_SAMPLE);
    const y = round(cell.baselineY - (samples.at(index) ?? 0) * GAIN_MM_PER_MV * PX_PER_MM);
    points.push(`${points.length === 0 ? "M" : "L"}${String(x)} ${String(y)}`);
  }
  return points.join("");
}

/**
 * The x of a sample in px from the left edge of the sheet.
 *
 * @param cell - The cell.
 * @param index - The sample index in the record.
 * @returns The x.
 */
export function sampleX(cell: SheetCell, index: number): number {
  return round(cell.x + (index - cell.firstSample) * PX_PER_SAMPLE);
}

function sampleIndexAt(timeMs: number, t0Ms: number): number {
  return Math.round(((timeMs - t0Ms) * RECORD_SAMPLE_RATE_HZ) / 1000);
}

/**
 * Splits a cell into the runs that are drawn as a trace and the runs that are drawn as a dashed
 * baseline (TL-08).
 *
 * @param cell - The cell.
 * @param dashed - The lead's unusable intervals in session time.
 * @param t0Ms - Session time of the first sample of the record.
 * @returns The runs to trace and the runs to dash, in order of time.
 */
export function splitCell(
  cell: SheetCell,
  dashed: readonly DashedInterval[],
  t0Ms: number,
): CellRuns {
  const dashes = dashed
    .map((interval): SampleRun => ({
      first: Math.max(sampleIndexAt(interval.fromMs, t0Ms), cell.firstSample),
      end: Math.min(sampleIndexAt(interval.toMs, t0Ms), cell.endSample),
    }))
    .filter((run) => run.first < run.end)
    .toSorted((left, right) => left.first - right.first);
  const traces: SampleRun[] = [];
  let next = cell.firstSample;
  for (const run of dashes) {
    if (run.first > next) {
      traces.push({ first: next, end: run.first });
    }
    next = Math.max(next, run.end);
  }
  if (next < cell.endSample) {
    traces.push({ first: next, end: cell.endSample });
  }
  return { traces, dashes };
}

/**
 * The path of the calibration pulse of a row: 1 mV high and 200 ms wide (TL-05).
 *
 * @param row - The row.
 * @returns SVG path data.
 */
export function calibrationPath(row: number): string {
  const baseline = rowBaselineY(row);
  const height = GAIN_MM_PER_MV * PX_PER_MM;
  const width = 0.2 * SPEED_MM_PER_S * PX_PER_MM;
  const left = 2 * PX_PER_MM;
  return [
    `M${String(PX_PER_MM)} ${String(baseline)}`,
    `L${String(left)} ${String(baseline)}`,
    `L${String(left)} ${String(baseline - height)}`,
    `L${String(left + width)} ${String(baseline - height)}`,
    `L${String(left + width)} ${String(baseline)}`,
    `L${String(left + width + 2 * PX_PER_MM)} ${String(baseline)}`,
  ].join("");
}

/**
 * The grid lines of the paper below the header: one path of the 1 mm lines and one of the 5 mm lines.
 *
 * @returns The path data of both.
 */
export function gridPaths(): GridPaths {
  const top = HEADER_HEIGHT_MM * PX_PER_MM;
  const lines = (step: number): string => {
    const vertical = Array.from(
      { length: Math.floor(SHEET_WIDTH_MM / step) + 1 },
      (_unused, index) =>
        `M${String(index * step * PX_PER_MM)} ${String(top)}V${String(SHEET_SIZE.height)}`,
    );
    const horizontal = Array.from(
      { length: Math.floor((SHEET_HEIGHT_MM - HEADER_HEIGHT_MM) / step) + 1 },
      (_unused, index) =>
        `M0 ${String(top + index * step * PX_PER_MM)}H${String(SHEET_SIZE.width)}`,
    );
    return [...vertical, ...horizontal].join("");
  };
  return { minor: lines(1), major: lines(5) };
}
