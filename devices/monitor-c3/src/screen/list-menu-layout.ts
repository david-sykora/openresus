import { textWidthPx } from "./text-metrics.js";
import { TEXT_STYLES } from "./typography.js";

import type { PixelRect } from "./geometry.js";

/**
 * The geometry of the main menu and its submenus (C3-OPT-028, C3-OPT-030, C3-SCR-061, C3-SCR-064):
 * rows of 29 px with a 1 px divider (pitch 30) in a 1 px frame, so a menu of n rows is 30 x n + 1 px
 * high.
 */
export const LIST_ROW_HEIGHT = 29;
export const LIST_ROW_PITCH = 30;

/** The main menu is a column x 487..639 whose first frame row is y 44 (C3-SCR-061). */
const MAIN_MENU_LEFT = 487;
const MAIN_MENU_WIDTH = 153;
const MAIN_MENU_TOP = 44;

/** The right frame of a submenu is the column left of the main menu (C3-OPT-030). */
const SUBMENU_RIGHT_FRAME = 486;

/** A submenu is moved up until its bottom frame is at y 454 at the lowest (C3-OPT-030). */
const LOWEST_FRAME_Y = 454;

/** The triangle of a main-menu row: 8 x 8 px at x 496..503, centred in the row (C3-SCR-062). */
export const TRIANGLE_LEFT = 496;
export const TRIANGLE_SIDE = 8;
export const TRIANGLE_TOP = Math.floor((LIST_ROW_HEIGHT - TRIANGLE_SIDE) / 2);

/** The capitals of the item text, 14 px, are centred in the row (C3-SCR-062): they start 7 px below the row top. */
export const LIST_TEXT_CAP_TOP = Math.floor((LIST_ROW_HEIGHT - TEXT_STYLES.menuItem.heightPx) / 2);

/**
 * The margin the width of a submenu adds to its longest entry, 55 px in total: the `Telemetry`
 * submenu is about 198 px wide (C3-OPT-030, OQ-772) and its longest entry, `Mission upload`, is
 * 143 px wide in the text class of the items.
 */
const SUBMENU_MARGIN_PX = 55;

/** The height of a menu of n rows: 30 x n + 1 px (C3-OPT-028). */
export function listMenuHeight(rows: number): number {
  return LIST_ROW_PITCH * rows + 1;
}

/**
 * The top of row `index` of a menu inside its frame.
 *
 * @param box - The frame of the menu.
 * @param index - The row, counted from 0 at the top.
 * @returns The first pixel row of the row.
 */
export function listRowTop(box: PixelRect, index: number): number {
  return box.y + 1 + index * LIST_ROW_PITCH;
}

/**
 * The frame of the main menu (C3-OPT-028): a column at the right edge of the curve area,
 * x 487..639, from y 44, one row of 29 px with its divider for each item.
 *
 * @param items - The number of items (13).
 * @returns The frame in screen px.
 */
export function mainMenuBox(items: number): PixelRect {
  return {
    x: MAIN_MENU_LEFT,
    y: MAIN_MENU_TOP,
    width: MAIN_MENU_WIDTH,
    height: listMenuHeight(items),
  };
}

/**
 * The width of a submenu, which fits its longest entry (C3-OPT-030).
 *
 * @param texts - The texts of all entries.
 * @returns The width in px, a whole number.
 */
export function submenuWidth(texts: readonly string[]): number {
  const longest = Math.max(
    0,
    ...texts.map((text) => textWidthPx(text, TEXT_STYLES.menuItem.sizePx)),
  );
  return Math.round(longest + SUBMENU_MARGIN_PX);
}

/**
 * The frame of a submenu (C3-OPT-030): its right frame at x 486 beside the main menu, its top row
 * level with the selected item and moved up if it would cross y 454.
 *
 * @param main - The frame of the main menu.
 * @param itemIndex - The selected item of the main menu.
 * @param entries - The number of entries.
 * @param width - The width that fits the longest entry.
 * @returns The frame in screen px.
 */
export function submenuBox(
  main: PixelRect,
  itemIndex: number,
  entries: number,
  width: number,
): PixelRect {
  const height = listMenuHeight(entries);
  const wantedTop = listRowTop(main, itemIndex) - 1;
  return {
    x: SUBMENU_RIGHT_FRAME - (width - 1),
    y: Math.min(wantedTop, LOWEST_FRAME_Y - (height - 1)),
    width,
    height,
  };
}
