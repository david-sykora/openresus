import { blockFocusBoxOf } from "../screen/block-layout.js";
import { boxOf } from "../screen/layout.js";
import { FILTER_SLOT, GAIN_SLOT, LEAD_SLOT } from "../screen/wave-layout.js";

import type { Box } from "../screen/layout.js";
import type { ScreenLayout } from "../screen/mode-layout.js";

/**
 * The focus boxes of the main-screen cursor (D3-SCR-060): the element ids, their boxes and the
 * order's building blocks. The ids are the names of D3-SCR-061.
 */

/** The ids of the focusable elements of the main screen. */
export const CURSOR_IDS = [
  "category",
  "dateTime",
  "ecg1Lead",
  "ecg1Gain",
  "ecg1Filter",
  "ecg2Lead",
  "ecg2Gain",
  "pacerMode",
  "pacerRate",
  "pacerOutput",
  "ecgBlock",
  "spo2Block",
  "prBlock",
  "co2Block",
  "nibpBlock",
] as const;

/** An element of the main screen that can have the cursor. */
export type CursorId = (typeof CURSOR_IDS)[number];

/**
 * Whether a focus target id names an element of the main screen.
 *
 * @param id - The id of a focus target.
 * @returns `true` for a cursor id.
 */
export function isCursorId(id: string): id is CursorId {
  return CURSOR_IDS.some((known) => known === id);
}

/** The patient category x 4..72 y 1..21 and the date and time x 1..156 y 23..44 (D3-SCR-060). */
export const CATEGORY_FOCUS: Box = boxOf(4, 1, 72, 21);
export const DATE_TIME_FOCUS: Box = boxOf(1, 23, 156, 44);

/** A slot of an ECG row spans from row top + 2 to row top + 27 (D3-SCR-060). */
const SLOT_TOP_OFFSET = 2;
const SLOT_BOTTOM_OFFSET = 27;

/**
 * The focus boxes of the pacer fields (D3-PAC-019, OQ-2421, OQ-2468): the mode box around its text,
 * and the rate and output boxes, 89 x 62 px at y 351..412, around the digits that are
 * right-aligned at x 597 and x 733.
 */
export const PACER_MODE_FOCUS: Box = boxOf(31, 313, 232, 338);
export const PACER_RATE_FOCUS: Box = boxOf(532, 351, 620, 412);
export const PACER_OUTPUT_FOCUS: Box = boxOf(666, 351, 754, 412);

/** The slot box of an ECG row's lead, gain or filter label (D3-SCR-060). */
function slotBoxOf(slot: Box, rowTop: number): Box {
  return boxOf(slot.left, rowTop + SLOT_TOP_OFFSET, slot.right, rowTop + SLOT_BOTTOM_OFFSET);
}

/** The label slot each ECG element occupies in its row (D3-SCR-060). */
const ECG_SLOTS: ReadonlyMap<CursorId, Box> = new Map([
  ["ecg1Lead", LEAD_SLOT],
  ["ecg1Gain", GAIN_SLOT],
  ["ecg1Filter", FILTER_SLOT],
  ["ecg2Lead", LEAD_SLOT],
  ["ecg2Gain", GAIN_SLOT],
]);

/** The boxes that do not depend on the layout: the category, the date and time and the pacer fields. */
const FIXED_BOXES: ReadonlyMap<CursorId, Box> = new Map([
  ["category", CATEGORY_FOCUS],
  ["dateTime", DATE_TIME_FOCUS],
  ["pacerMode", PACER_MODE_FOCUS],
  ["pacerRate", PACER_RATE_FOCUS],
  ["pacerOutput", PACER_OUTPUT_FOCUS],
]);

/** The top of the row an ECG element lies in: `wave1` for ECG1, the row that shows ECG2 for ECG2. */
function ecgRowTop(
  id: CursorId,
  layout: ScreenLayout,
  ecg2Row: string | undefined,
): number | undefined {
  const rowId = id.startsWith("ecg2") ? ecg2Row : "wave1";
  return layout.rows.find((row) => row.id === rowId)?.box.top;
}

/**
 * The focus box of an element in a layout (D3-SCR-060, D3-SCR-046), or `undefined` for an element
 * the layout does not show.
 *
 * @param id - The element.
 * @param layout - The layout of the mode.
 * @param ecg2Row - The id of the row that shows ECG2, if one does.
 * @returns The box of the cursor outline.
 */
export function focusBoxOf(
  id: CursorId,
  layout: ScreenLayout,
  ecg2Row: string | undefined,
): Box | undefined {
  const fixed = FIXED_BOXES.get(id);
  if (fixed !== undefined) {
    return fixed;
  }
  const slot = ECG_SLOTS.get(id);
  if (slot !== undefined) {
    const top = ecgRowTop(id, layout, ecg2Row);
    return top === undefined ? undefined : slotBoxOf(slot, top);
  }
  const block = layout.blocks.find((candidate) => candidate.id === id);
  return block === undefined ? undefined : blockFocusBoxOf(block.box);
}
