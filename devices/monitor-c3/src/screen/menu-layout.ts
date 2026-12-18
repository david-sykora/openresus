import { fieldRect, slotCentre, SCREEN_WIDTH } from "./geometry.js";
import { textWidthPx } from "./text-metrics.js";

import type { FieldId } from "../menus/field-order.js";
import type { SoftkeySlot } from "../menus/softkey-menu.js";
import type { PixelRect } from "./geometry.js";

/** Rows are 23 px high with 1 px dividers, so the pitch is 24 px (C3-SCR-050). */
export const MENU_ROW_HEIGHT = 23;
export const MENU_ROW_PITCH = 24;

/** The row text is cap 11 px high, centred in the 23 px row: capitals start 6 px below the row top. */
export const MENU_ROW_CAP_TOP = 6;

/** The jog-dial symbol: 13 px, its right edge 5 px inside the frame, centred in the row (C3-SCR-051). */
export const MENU_SYMBOL_RIGHT_INSET = 5;
export const MENU_SYMBOL_TOP = 5;

/**
 * The width of a menu is the longest row text plus a margin on both sides: 70 px in total, or 79
 * px when a row carries the jog-dial symbol. The two margins give the
 * `PR` menu 143 px and the ECG curve menu 177 px (C3-SCR-050; OQ-531).
 */
const MARGIN_PLAIN_PX = 70;
const MARGIN_WITH_SYMBOL_PX = 79;

/** A menu that would cross x 639 opens to the left, its right frame 8 px left of the field (C3-SCR-053). */
const LEFT_GAP_PX = 8;

/** The top-left frame pixel lies at field left + 39 and at field top + 9 or + 8 (C3-SCR-053). */
const FIELD_OFFSET_X = 39;
const PARAMETER_OFFSET_Y = 9;
const CURVE_OFFSET_Y = 8;

/** The last row a context menu may reach, and the bottom frame of a softkey menu (C3-SCR-053, C3-SCR-057). */
const LOWEST_FRAME_Y = 454;
const SOFTKEY_MENU_BOTTOM_Y = 455;

/** The left edge and width of a softkey menu with a fixed position. */
interface PlacedMenu {
  readonly x: number;
  readonly width: number;
}

/**
 * The menus whose position the specification gives: the QRS menu stands at x 18..103
 * (C3-SCR-057), the metronome menu at x about 6..150 (C3-CPR-001) and the sync menu at x 92..237
 * (C3-SYN-001); a menu without an entry here is centred on its softkey.
 */
const PLACED_SOFTKEY_MENUS: ReadonlyMap<string, PlacedMenu> = new Map([
  ["qrs", { x: 18, width: 86 }],
  ["metronome", { x: 6, width: 145 }],
  ["sync", { x: 92, width: 146 }],
]);

/** The height of a menu of n rows: 24 x n + 1 px (C3-SCR-050). */
export function menuHeight(rows: number): number {
  return MENU_ROW_PITCH * rows + 1;
}

/**
 * The width of a menu that fits its longest text.
 *
 * @param texts - The texts of all rows, every value a row can show included.
 * @param withSymbol - Whether a row carries the jog-dial symbol.
 * @returns The width in px, a whole number.
 */
export function fittingWidth(texts: readonly string[], withSymbol: boolean): number {
  const longest = Math.max(0, ...texts.map((text) => textWidthPx(text)));
  return Math.round(longest + (withSymbol ? MARGIN_WITH_SYMBOL_PX : MARGIN_PLAIN_PX));
}

/**
 * The frame of the context menu of a field (C3-SCR-053): top-left at field left + 39 and field top
 * + 9 (parameter field) or + 8 (curve field); a menu that would cross x 639 opens to the left with
 * its right frame 8 px left of the field; a menu that would cross y 454 moves up until its bottom
 * frame is at y 454 (OQ-517).
 *
 * @param field - The field the menu belongs to.
 * @param width - The width of the menu.
 * @param rows - The number of rows.
 * @returns The frame in screen px.
 */
export function contextMenuBox(field: FieldId, width: number, rows: number): PixelRect {
  const rect = fieldRect(field);
  const height = menuHeight(rows);
  const right = rect.x + FIELD_OFFSET_X + width - 1;
  const x = right > SCREEN_WIDTH - 1 ? rect.x - LEFT_GAP_PX - (width - 1) : rect.x + FIELD_OFFSET_X;
  const wantedY = rect.y + (field.startsWith("parameter") ? PARAMETER_OFFSET_Y : CURVE_OFFSET_Y);
  const y = Math.min(wantedY, LOWEST_FRAME_Y - (height - 1));
  return { x, y, width, height };
}

/**
 * The frame of a softkey context menu: standing on the softkey line with its bottom frame at
 * y 455; the QRS menu at x 18..103, any other menu centred on its softkey and kept
 * inside x 1..638 (C3-SCR-057, OQ-518).
 *
 * @param menuId - The id of the menu definition.
 * @param slot - The softkey that opened it.
 * @param width - The width that fits the texts.
 * @param rows - The number of rows.
 * @returns The frame in screen px.
 */
export function softkeyMenuBox(
  menuId: string,
  slot: SoftkeySlot,
  width: number,
  rows: number,
): PixelRect {
  const height = menuHeight(rows);
  const y = SOFTKEY_MENU_BOTTOM_Y - height + 1;
  const placed = PLACED_SOFTKEY_MENUS.get(menuId);
  if (placed !== undefined) {
    return { x: placed.x, y, width: placed.width, height };
  }
  const centred = Math.round(slotCentre(slot) - width / 2);
  const x = Math.min(Math.max(centred, 1), SCREEN_WIDTH - 1 - width);
  return { x, y, width, height };
}
