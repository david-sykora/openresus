import { heightOf } from "./layout.js";

import type { Box } from "./layout.js";
import type { BlockId } from "./mode-layout.js";

/**
 * The geometry inside a parameter block (D3-SCR-039 to D3-SCR-046). Offsets are from the block's
 * left, top and right edge, in px. The perfusion meter is in `perfusion-meter.ts`, the NIBP parts
 * in `nibp-parts.ts`.
 */

/** The label is left-aligned at block left + 7 with its cap top at block top + 8; the unit is right-aligned at block right - 7 (D3-SCR-039). */
export const BLOCK_LABEL_X_OFFSET = 7;
export const BLOCK_LABEL_CAP_OFFSET = 8;
export const BLOCK_UNIT_RIGHT_INSET = 7;
/** The unit `%` of the SpO2 block is right-aligned at x 660 (D3-SCR-039). */
export const SPO2_UNIT_X = 660;

/**
 * The value area starts 20 px below the block top; the value is left-aligned at block left + 44
 * (D3-SCR-041). The HR of an `ecgBlock` below 110 px (Monitor mode) starts it 10 px below the top, so its
 * digits are centred at block top + 51.
 */
export const VALUE_TOP_OFFSET = 20;
export const MONITOR_HR_VALUE_TOP_OFFSET = 10;
export const VALUE_X_OFFSET = 44;
/** An `ecgBlock` at least this high has the value class `valueXL` (D3-SCR-041). */
export const VALUE_XL_MIN_BLOCK_HEIGHT = 110;

/** The limits: right-aligned at block left + 35, 25 px apart; the high limit's cap top is 17 px above the value's centre (D3-SCR-040, OQ-2060). */
export const LIMIT_X_OFFSET = 35;
export const LIMIT_PITCH = 25;
export const LIMIT_HIGH_CAP_ABOVE_CENTRE = 17;
/** In `nibpBlock` the high limit's cap top is at block top + 34 (D3-SCR-040). */
export const NIBP_LIMIT_HIGH_CAP_OFFSET = 34;

/**
 * The no-value bars: 0.41 h wide, 0.14 h high, 0.06 h apart, h the digit height of the class, from
 * block left + 40 and centred 3 px below the value's centre (D3-SCR-042).
 */
export const NO_VALUE_BAR_COUNT = 3;
export const NO_VALUE_BAR_WIDTH_RATIO = 0.41;
export const NO_VALUE_BAR_HEIGHT_RATIO = 0.14;
export const NO_VALUE_BAR_GAP_RATIO = 0.06;
export const NO_VALUE_X_OFFSET = 40;
export const NO_VALUE_CENTRE_DROP_PX = 3;
/** The bars start this far left of the digit place: block left + 44 - block left + 40. */
export const NO_VALUE_LEAD_PX = VALUE_X_OFFSET - NO_VALUE_X_OFFSET;

/** The alarm-off mark: an 18 x 18 px triangle with two 3 px strokes, centred at block left + 24 on the value's centre (D3-SCR-043). */
export const ALARM_OFF_X_OFFSET = 24;
export const ALARM_OFF_SIZE = 18;
export const ALARM_OFF_OUTLINE_PX = 1.5;
export const ALARM_OFF_STROKE_PX = 3;

/** The heart: about 23 x 18 px (its path, `HEART_PATH`) at block left + 164, block top + 24 (D3-SCR-045). */
export const HEART_X_OFFSET = 164;
export const HEART_Y_OFFSET = 24;

/**
 * The `PVCs` line inside `ecgBlock` (D3-SCR-124, D3-ECG-040, OQ-2423): the label `blockLabel` at
 * block left + 193 with its cap top at block top + 59, the value `valueXS` at block left + 213 with
 * its digits centred at block top + 81 (the digits of the 93 px Monitor block end above the rows of
 * the cursor, OQ-2487), the no-value bars from block left + 213.
 */
export const PVCS_LABEL_X_OFFSET = 193;
export const PVCS_LABEL_CAP_OFFSET = 59;
export const PVCS_VALUE_X_OFFSET = 213;
export const PVCS_VALUE_CENTRE_OFFSET = 81;

/**
 * The `awRR` and `Fi` lines inside `co2Block` (D3-SCR-123, D3-CO2-001, OQ-2423): the labels
 * `blockLabel` right-aligned at block left + 194 with their cap tops at block top + 41 and + 71, the
 * values `valueS` left-aligned at block left + 199 on the label's baseline, the dashes 11 x 4 px at a
 * 15 px pitch from block left + 199, centred on the cap centre of the label (cap top + 6).
 */
export const SECONDARY_LABEL_RIGHT_OFFSET = 194;
export const SECONDARY_VALUE_X_OFFSET = 199;
export const SECONDARY_AWRR_CAP_OFFSET = 41;
export const SECONDARY_FI_CAP_OFFSET = 71;
export const SECONDARY_DASH_COUNT = 3;
export const SECONDARY_DASH_WIDTH = 11;
export const SECONDARY_DASH_HEIGHT = 4;
export const SECONDARY_DASH_PITCH = 15;
export const SECONDARY_DASH_CAP_CENTRE = 6;

/** The focus box of a block: its edges inset 1 px (D3-SCR-046). */
export const BLOCK_FOCUS_INSET = 1;

/**
 * The y of the vertical centre of the value in a block: the middle of the value area, which runs from
 * block top + 20 (block top + 10 for the HR of the Monitor `ecgBlock`) to block bottom.
 *
 * @param box - The block.
 * @param id - Which block it is: the Monitor `ecgBlock` (below 110 px) has a taller value area.
 * @returns The centre line, in px.
 */
export function valueCentreOf(box: Box, id: BlockId): number {
  const top =
    id === "ecgBlock" && heightOf(box) < VALUE_XL_MIN_BLOCK_HEIGHT
      ? MONITOR_HR_VALUE_TOP_OFFSET
      : VALUE_TOP_OFFSET;
  return Math.floor((box.top + top + box.bottom + 1) / 2);
}

/**
 * The cap top of the high limit of a block (D3-SCR-040): 17 px above the value's centre, in
 * `nibpBlock` block top + 34.
 *
 * @param box - The block.
 * @param id - Which block it is.
 * @returns The first row of the capitals, in px.
 */
export function limitHighCapTopOf(box: Box, id: BlockId): number {
  return id === "nibpBlock"
    ? box.top + NIBP_LIMIT_HIGH_CAP_OFFSET
    : valueCentreOf(box, id) - LIMIT_HIGH_CAP_ABOVE_CENTRE;
}

/**
 * The focus box of a block (D3-SCR-046): its edges inset 1 px.
 *
 * @param box - The block.
 * @returns The box the cursor outlines.
 */
export function blockFocusBoxOf(box: Box): Box {
  return {
    left: box.left + BLOCK_FOCUS_INSET,
    top: box.top + BLOCK_FOCUS_INSET,
    right: box.right - BLOCK_FOCUS_INSET,
    bottom: box.bottom - BLOCK_FOCUS_INSET,
  };
}
