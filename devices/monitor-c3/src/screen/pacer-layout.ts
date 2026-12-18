import { CURVE_ANATOMY } from "./CurveField.js";

import type { PixelRect } from "./geometry.js";

/**
 * The layout of the pacer panel and of the markers on the curves in screen px (C3-PAC-004,
 * C3-PAC-009 to C3-PAC-015, C3-PAC-041 to C3-PAC-046). The y positions are screen rows; the rows of
 * the markers in a curve field are offsets from its top.
 */

/** The left column: x 12; the capitals of `Pacer` stand on y 282..296 (C3-PAC-010). */
export const LEFT_COLUMN_X = 12;
export const PACER_LINE_1_CAP_TOP = 282;
/** Line 2 `DEMAND` / `FIX`: the specification gives y 307..326 for capitals of 15 px; the centre of that range (OQ-819). */
export const PACER_LINE_2_CAP_TOP = 309;
/** Line 3 `(OVERDRIVE)` stands on y 341..357 with its parentheses, which reach 4 px below the baseline: its capitals start at y 338 (OQ-819). */
export const PACER_LINE_3_CAP_TOP = 338;

/** The labels of the value fields: bold, capitals from y 278 (C3-PAC-011, C3-PAC-012). */
export const FIELD_LABEL_CAP_TOP = 278;

/** The value boxes: a 1 px outline around x 192..359 and x 417..605, y 302..391 (C3-PAC-011, C3-PAC-012). */
export const INTENSITY_BOX: PixelRect = { x: 192, y: 302, width: 168, height: 90 };
export const FREQUENCY_BOX: PixelRect = { x: 417, y: 302, width: 189, height: 90 };

/** The label of a box stands at the box x + 1 (x 193 and x 418). */
export const LABEL_INSET_PX = 1;

/** The baseline of the large digits (C3-PAC-011). */
export const VALUE_BASELINE_Y = 371;

/** The right end of the unit inside the box: `mA` ends at x 356, `/min` at x 600 (C3-PAC-011, C3-PAC-012). */
export const INTENSITY_UNIT_END_X = 357;
export const FREQUENCY_UNIT_END_X = 601;

/** The jog-dial symbol before the instruction of a selection is about 30 px, 3 px left of the text (C3-PAC-013, OQ-818). */
export const PACER_JOG_SYMBOL_PX = 30;
export const PACER_JOG_GAP_PX = 3;

/** The divider above the instruction line: x 4..636 at y 406 (C3-PAC-013). */
export const PACER_DIVIDER: PixelRect = { x: 4, y: 406, width: 633, height: 1 };

/** The tabs: a box in the softkey line, 20 px high (C3-PAC-015). */
export const TAB_TOP_OFFSET_PX = 1;
export const TAB_HEIGHT_PX = 20;
/** A tab is wider than its slot when its label needs it: `Continue pacing` spans about x 253..378. */
export const TAB_PADDING_PX = 5;

/** The placement window x 121..520, y 160..388 (C3-PAC-004). */
export const PLACEMENT_WINDOW: PixelRect = { x: 121, y: 160, width: 400, height: 229 };

/** The markers of curve field 1, as offsets from the top of the field and screen columns (C3-PAC-041, C3-PAC-044). */
export const LOZENGE_LARGE = { offsetX: 16, offsetY: 6, size: 15 } as const;
export const STIM_OFFSET_X = 32;
/** The capitals of `STIM` are 9 px high in the row y +6..+20 of the heart: they start at y +9. */
export const STIM_CAP_TOP = 9;

/** The spike: 1 px wide, 46 px high from 30 px above to 15 px below the baseline of the curve (C3-PAC-045). */
export const SPIKE = { above: 30, below: 15, baselineY: CURVE_ANATOMY.baselineY } as const;

/** The small lozenge in the QRS marker row, 5 px wide and high, at y +89..+93 (C3-PAC-046, C3-ECG-008). */
export const LOZENGE_SMALL = { top: 89, size: 5 } as const;
