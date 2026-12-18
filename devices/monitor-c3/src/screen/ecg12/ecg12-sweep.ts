import type { SweepConfig, SweepSampler } from "@openresus/device-sdk/sweep";

import { ECG12_PREVIEW_SPEED_MM_PER_S } from "../../ecg12/index.js";
import { entryOf } from "../../lookup.js";
import { ECG_RATE_HZ } from "../curve-samplers.js";
import { BASELINE_DASH, ERASE_GAP_PX, TRACE_LINE_PX } from "../curve-sweep.js";
import { PX_PER_MM } from "../geometry.js";
import { SCREEN_THEME } from "../theme.js";
import { ECG12_BASELINE_Y, ECG12_CELL_SIZE, ECG12_PX_PER_MV_AT_X1 } from "./ecg12-layout.js";

import type { Ecg12Gain } from "../../ecg12/index.js";
import type { PaletteName } from "../theme.js";
import type { Ecg12Cell } from "./ecg12-layout.js";

/** What changes the sweep of the cells: the restart of the preview, the gain and the palette. */
export interface Ecg12SweepSetup {
  /** The clock time at which the preview opened or restarted: the write point starts at the left edge then (C3-L12-020). */
  readonly previewStartMs: number;
  readonly gain: Ecg12Gain;
  readonly palette: PaletteName;
}

/**
 * The sweep of one cell of the preview: the SDK sweep over the trace area of the cell at 6.25 mm/s,
 * 20 px per mV times the gain from the baseline at the cell row +26, a stroke of 1 px clipped to the
 * cell, in the colour `ecg`, written from the left at `previewStartMs` and continued as an erase bar
 * with the gap of 20 px (C3-L12-012, C3-L12-020, OQ-829).
 *
 * @param cell - The cell.
 * @param setup - The restart time, the gain and the palette.
 * @param sample - The sampler of the lead of the cell.
 * @returns The configuration for the sweep canvas.
 */
export function ecg12SweepConfigOf(
  cell: Ecg12Cell,
  setup: Ecg12SweepSetup,
  sample: SweepSampler,
): SweepConfig {
  const colour = entryOf(SCREEN_THEME, setup.palette).ecg;
  return {
    rect: cell.trace,
    pxPerMm: PX_PER_MM,
    speedMmPerS: ECG12_PREVIEW_SPEED_MM_PER_S,
    sampleRateHz: ECG_RATE_HZ,
    sample,
    mapping: {
      gainPxPerUnit: ECG12_PX_PER_MV_AT_X1 * setup.gain,
      baselineY: ECG12_BASELINE_Y,
      minY: 0,
      maxY: ECG12_CELL_SIZE.height - 1,
    },
    eraseGapPx: ERASE_GAP_PX,
    lineWidth: TRACE_LINE_PX,
    colour,
    originMs: setup.previewStartMs,
    disconnected: false,
    baseline: { dash: BASELINE_DASH, lineWidth: TRACE_LINE_PX, colour },
  };
}
