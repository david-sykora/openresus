import { boxOf } from "./layout.js";

import type { Box } from "./layout.js";

/**
 * The geometry inside a waveform row (D3-SCR-012, D3-SCR-030 to D3-SCR-034) and the sweep of its
 * trace band (D3-SCR-117, D3-SCR-118).
 */

/** The panel is 152.4 mm wide for 800 px: `pxPerMm` 800 / 152.4 = 5.249, written 5.25 as 02 does (D3-SCR-002). */
export const PX_PER_MM = 5.25;

/** The trace band of a row: x 12..524, 513 px (D3-SCR-012). */
export const TRACE_BAND_LEFT = 12;
export const TRACE_BAND_RIGHT = 524;
export const TRACE_BAND_WIDTH = TRACE_BAND_RIGHT - TRACE_BAND_LEFT + 1;

/** The erase gap ahead of the write position, in px (D3-SCR-117). */
export const ERASE_GAP_PX = 8;

/** The trace and the dashed line are 2 px wide (D3-SCR-035, D3-SCR-036). */
export const TRACE_LINE_PX = 2;

/** The cap top of the label line is this far below the row top, and below the top of the auxiliary row (D3-SCR-030). */
export const LABEL_CAP_OFFSET = 9;
export const AUX_LABEL_CAP_OFFSET = 8;

/** The label slots of an ECG row (D3-SCR-031): the lead, the gain and the filter are centred in them. */
export const LEAD_SLOT: Box = boxOf(2, 0, 73, 0);
export const GAIN_SLOT: Box = boxOf(85, 0, 144, 0);
export const FILTER_SLOT: Box = boxOf(180, 0, 259, 0);
/** The notch text is left-aligned at x 305, the name of a pleth or CO2 row at x 8. */
export const NOTCH_X = 305;
export const NAME_X = 8;

/** The calibration bar: x 79..80, its label left at x 83, 52.5 px for 1 mV at `X 1` (D3-SCR-032). */
export const CALIBRATION_BAR_LEFT = 79;
export const CALIBRATION_BAR_WIDTH = 2;
export const CALIBRATION_LABEL_X = 83;
/** 10 mm/mV at 5.25 px/mm. */
export const PX_PER_MV = 52.5;

/**
 * The CO2 scale lines (D3-SCR-034, OQ-2408): the scale top at row top + 16 from x 38, its number left at
 * x 44 with the cap top 3 px below the line; zero at row bottom - 13 from x 12, its `0` at x 44 with the
 * baseline 2 px above the line.
 */
export const CO2_ZERO_FROM_BOTTOM = 13;
export const CO2_SCALE_TOP_FROM_TOP = 16;
export const CO2_SCALE_TOP_LINE_LEFT = 38;
export const CO2_SCALE_NUMBER_X = 44;
export const CO2_NUMBER_BELOW_TOP_LINE = 3;
export const CO2_NUMBER_ABOVE_ZERO_LINE = 2;
/** The dotted scale lines are 1 px high, 2 px on and 2 px off (D3-SCR-034). */
export const CO2_DOT_ON_PX = 2;
export const CO2_DOT_OFF_PX = 2;
