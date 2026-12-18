import { qrsOnsetsOf, resampleSignal } from "@openresus/device-sdk/twelve-lead";
import type { DashedInterval, ResampledSignal } from "@openresus/device-sdk/twelve-lead";

import { ECG_RATE_HZ } from "../curve-samplers.js";
import {
  ECG12_BASELINE_Y,
  ECG12_CELLS,
  ECG12_CELL_SIZE,
  ECG12_DOT_PITCH_PX,
  ECG12_DOT_PX,
  ECG12_LEAD_II_CELL,
  ECG12_PX_PER_MS,
  ECG12_PX_PER_MV_AT_X1,
  ECG12_TRACE_WIDTH,
} from "./ecg12-layout.js";
import { averagedSamples, filterLag, inPeriods, leadIndexOf } from "./ecg12-sampler.js";
import { ECG12_STEP_MS } from "./ecg12-source.js";

import type { Ecg12Gain, Ecg12LowPassHz } from "../../ecg12/index.js";
import type { FrozenWindow } from "../../twelve-lead/index.js";
import type { Ecg12Cell } from "./ecg12-layout.js";
import type { ColumnRun } from "./ecg12-overlay.js";

/** The saved window is drawn from 2 500 samples at the rate of the cells (C3-L12-026). */
export const FROZEN_SAMPLES = 2500;

/** One cell of the frozen grid. */
export interface FrozenCell {
  readonly cell: Ecg12Cell;
  /** The `points` of the polylines of the stretches with signal, in screen px. */
  readonly runs: readonly string[];
  /** The columns of the dots of the stretches without signal (C3-L12-019, OQ-847). */
  readonly dots: readonly ColumnRun[];
}

/** The frozen grid: the twelve cells and the screen x of the centres of the QRS complexes under lead II (C3-L12-013). */
export interface FrozenGrid {
  readonly cells: readonly FrozenCell[];
  readonly markers: readonly number[];
}

/**
 * Re-samples the saved window once for the twelve cells (C3-L12-026): from its start, 2 500
 * samples at 250 Hz, which is 10 s, with the re-sampler of the history.
 *
 * @param window - The window `Start` saved.
 * @returns The twelve leads with their dashed periods.
 */
export function resampleWindow(window: FrozenWindow): ResampledSignal {
  return resampleSignal(window.signal, {
    t0Ms: window.windowStartMs,
    count: FROZEN_SAMPLES,
    sampleRateHz: ECG_RATE_HZ,
  });
}

/** The y of a sample in the cell: 20 px per mV times the gain from the baseline, kept in the cell (C3-L12-012). */
function yOf(cell: Ecg12Cell, value: number, gain: Ecg12Gain): number {
  const raw = ECG12_BASELINE_Y - value * ECG12_PX_PER_MV_AT_X1 * gain;
  return cell.rect.y + Math.min(Math.max(raw, 0), ECG12_CELL_SIZE.height - 1);
}

/** The screen x of a time in the window, at the px per ms of the preview sweep (C3-L12-026). */
function xOf(cell: Ecg12Cell, windowStartMs: number, timeMs: number): number {
  return cell.trace.x + (timeMs - windowStartMs) * ECG12_PX_PER_MS;
}

/** The text of a `points` attribute of a polyline. */
function pointsText(points: readonly (readonly [number, number])[]): string {
  return points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
}

/** The runs of samples with signal as `points` texts: a run ends where the lead has none. */
function runsOf(
  cell: Ecg12Cell,
  samples: readonly number[],
  dark: readonly boolean[],
  setup: FrozenSetup,
): readonly string[] {
  const runs: (readonly [number, number])[][] = [];
  let open = false;
  samples.forEach((value, index) => {
    if (dark.at(index) === true) {
      open = false;
      return;
    }
    const point: readonly [number, number] = [
      xOf(cell, setup.windowStartMs, setup.windowStartMs + index * ECG12_STEP_MS),
      yOf(cell, value, setup.gain),
    ];
    if (open) {
      runs.at(-1)?.push(point);
    } else {
      runs.push([point]);
      open = true;
    }
  });
  return runs.filter((run) => run.length > 1).map(pointsText);
}

/**
 * The columns of one stretch without signal in a cell: the columns whose centre lies in the
 * stretch, dotted 2 px on and 2 px off from the first column (C3-L12-019).
 */
function dotsOf(
  cell: Ecg12Cell,
  stretch: DashedInterval,
  windowStartMs: number,
): readonly ColumnRun[] {
  const first = Math.ceil(xOf(cell, windowStartMs, stretch.fromMs) - cell.trace.x - 0.5);
  const end = Math.ceil(xOf(cell, windowStartMs, stretch.toMs) - cell.trace.x - 0.5);
  const lastColumn = Math.min(end, ECG12_TRACE_WIDTH);
  const runs: ColumnRun[] = [];
  for (let column = Math.max(first, 0); column < lastColumn; column += ECG12_DOT_PITCH_PX) {
    const width = Math.min(ECG12_DOT_PX, lastColumn - column);
    runs.push({ x: cell.trace.x + column, width });
  }
  return runs;
}

/** What the cells of the frozen grid are drawn with. */
export interface FrozenSetup {
  readonly windowStartMs: number;
  readonly gain: Ecg12Gain;
  readonly lowPassHz: Ecg12LowPassHz;
}

/** The sample times of the window that fall into a period without signal. */
function darkSamples(
  count: number,
  periods: readonly DashedInterval[],
  startMs: number,
): readonly boolean[] {
  return Array.from({ length: count }, (_unused, index) =>
    inPeriods(periods, startMs + index * ECG12_STEP_MS),
  );
}

function cellOf(cell: Ecg12Cell, drawn: ResampledSignal, setup: FrozenSetup): FrozenCell {
  const lead = drawn.leads.at(leadIndexOf(cell.lead));
  const raw = lead?.samples ?? new Float32Array(drawn.count);
  const periods = lead?.dashed ?? [];
  const samples = averagedSamples(raw, 0, filterLag(setup.lowPassHz), 0, drawn.count);
  return {
    cell,
    runs: runsOf(cell, samples, darkSamples(drawn.count, periods, setup.windowStartMs), setup),
    dots: periods.flatMap((stretch) => dotsOf(cell, stretch, setup.windowStartMs)),
  };
}

/** The screen x of the centre of each QRS of lead II that has signal (C3-L12-013). */
function markersOf(drawn: ResampledSignal, window: FrozenWindow): readonly number[] {
  const periods = drawn.leads.at(leadIndexOf("II"))?.dashed ?? [];
  const endMs = window.windowStartMs + FROZEN_SAMPLES * ECG12_STEP_MS;
  return qrsOnsetsOf(window.signal)
    .map((qrs) => qrs.atMs + qrs.qrsMs / 2)
    .filter(
      (centre) => centre >= window.windowStartMs && centre < endMs && !inPeriods(periods, centre),
    )
    .map((centre) => xOf(ECG12_LEAD_II_CELL, window.windowStartMs, centre));
}

/**
 * The frozen grid of the saved window (C3-L12-026, C3-L12-031, C3-L12-035): the samples in time
 * order from x 48 and x 368 at the px per ms of the preview sweep, oldest at the left and without an
 * erase gap, with the gain and the low pass in force, the stretches without signal as dots and the
 * QRS markers of the window.
 *
 * @param window - The window `Start` saved.
 * @param drawn - The window re-sampled by {@link resampleWindow}.
 * @param gain - The gain in force.
 * @param lowPassHz - The low pass in force.
 * @returns What the grid draws.
 */
export function frozenGridOf(
  window: FrozenWindow,
  drawn: ResampledSignal,
  gain: Ecg12Gain,
  lowPassHz: Ecg12LowPassHz,
): FrozenGrid {
  const setup: FrozenSetup = { windowStartMs: window.windowStartMs, gain, lowPassHz };
  return {
    cells: ECG12_CELLS.map((cell) => cellOf(cell, drawn, setup)),
    markers: markersOf(drawn, window),
  };
}

/**
 * The frozen grid when the history covered nothing and no window was saved: the no-signal line in
 * all twelve cells, without markers (OQ-847).
 *
 * @returns The grid.
 */
export function noHistoryGrid(): FrozenGrid {
  return {
    cells: ECG12_CELLS.map((cell) => ({
      cell,
      runs: [],
      dots: dotsOf(cell, { fromMs: 0, toMs: FROZEN_SAMPLES * ECG12_STEP_MS }, 0),
    })),
    markers: [],
  };
}
