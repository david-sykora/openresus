import { boxOf } from "../screen/layout.js";
import { FOOTER_EXIT, FOOTER_PREVIOUS } from "./menu-types.js";

import type { Box } from "../screen/layout.js";
import type { MenuColumn, MenuDefinition, MenuFooter, MenuItem } from "./menu-types.js";

/**
 * The geometry of the menu panel (D3-SCR-067, D3-SCR-068, D3-SCR-070, D3-SCR-073), in screen px. The
 * panel is the same for every menu; the owner gives only the rows, columns and footer.
 */

/** The panel x 0..799 y 191..424, its frame 1 px (D3-SCR-067). */
export const PANEL_BOX: Box = boxOf(0, 191, 799, 424);

/** The title bar y 192..226 and the body y 228..423 (D3-SCR-067). */
export const TITLE_BAR: Box = boxOf(1, 192, 798, 226);
export const PANEL_BODY: Box = boxOf(1, 228, 798, 423);

/** The centre of the title (D3-SCR-067). */
export const TITLE_CENTRE_X = 400;

/** The columns of the item grid (D3-SCR-068). */
export const COLUMN_LEFT: readonly [number, number] = [61, 421];
export const COLUMN_RIGHT: readonly [number, number] = [360, 720];

/** The first row y of the grid, and the height the rows share (D3-SCR-068). */
export const GRID_TOP = 236;
export const GRID_HEIGHT = 146;
/** An item is this much lower than its row pitch (D3-SCR-068). */
export const ITEM_GAP = 8;

/** A field's label is left-aligned at column left + 6, its control starts at column left + 165 (D3-SCR-069). */
export const FIELD_LABEL_INSET = 6;
export const FIELD_CONTROL_OFFSET = 165;
/** A button's label is left-aligned at item left + 11 (D3-SCR-069). */
export const BUTTON_LABEL_INSET = 11;
/** The chevron box of a drop-down control (D3-SCR-069). */
export const CHEVRON_BOX_WIDTH = 17;

/** The rule across the footer, its white line below it, and the footer buttons (D3-SCR-070). */
export const FOOTER_RULE: Box = boxOf(13, 382, 788, 382);
export const FOOTER_WHITE_LINE: Box = boxOf(13, 383, 788, 383);
const FOOTER_TOP = 388;
const FOOTER_BOTTOM = 419;
const EXIT_ALONE: Box = boxOf(51, FOOTER_TOP, 750, FOOTER_BOTTOM);
const PREVIOUS_BOX: Box = boxOf(32, FOOTER_TOP, 385, FOOTER_BOTTOM);
const EXIT_WITH_PREVIOUS: Box = boxOf(416, FOOTER_TOP, 771, FOOTER_BOTTOM);

/** The last row of the body a list may use (D3-SCR-073) and the most rows it shows. */
export const LIST_LIMIT_Y = 423;
export const LIST_MAX_ROWS = 6;

/**
 * The number of rows in the taller column of a menu, which sets the row pitch (D3-SCR-068).
 *
 * @param items - The items of the menu.
 * @returns The rows of the taller column, at least 1.
 */
export function rowCountOf(items: readonly MenuItem[]): number {
  return Math.max(1, ...items.map((item) => item.row + 1));
}

/**
 * The row pitch for n rows in the taller column: floor(146 / n) (D3-SCR-068).
 *
 * @param rows - The rows of the taller column.
 * @returns The pitch in px.
 */
export function pitchOf(rows: number): number {
  return Math.floor(GRID_HEIGHT / rows);
}

/**
 * The height of an item: the pitch less 8 px (D3-SCR-068).
 *
 * @param rows - The rows of the taller column.
 * @returns The height in px.
 */
export function itemHeightOf(rows: number): number {
  return pitchOf(rows) - ITEM_GAP;
}

function columnLeft(column: MenuColumn): number {
  return column === 0 ? COLUMN_LEFT[0] : COLUMN_LEFT[1];
}

function columnRight(column: MenuColumn): number {
  return column === 0 ? COLUMN_RIGHT[0] : COLUMN_RIGHT[1];
}

/**
 * The box of an item in the grid (D3-SCR-068): its column, the first row at y 236, the pitch of the
 * taller column and the height pitch - 8.
 *
 * @param definition - The menu.
 * @param item - The item.
 * @returns The box of the item (the one its owner gave it, for a table); for a field the label and the control lie inside it.
 */
export function itemBoxOf(definition: MenuDefinition, item: MenuItem): Box {
  if (item.place !== undefined) {
    return item.place.box;
  }
  const rows = rowCountOf(definition.items);
  const top = GRID_TOP + item.row * pitchOf(rows);
  return boxOf(
    columnLeft(item.column),
    top,
    columnRight(item.column),
    top + itemHeightOf(rows) - 1,
  );
}

/**
 * The control of a field: column left + 165 to the column's right edge, the height of the item (D3-SCR-069).
 *
 * @param itemBox - The box of the field's item.
 * @returns The box of the control.
 */
export function controlBoxOf(itemBox: Box): Box {
  return boxOf(itemBox.left + FIELD_CONTROL_OFFSET, itemBox.top, itemBox.right, itemBox.bottom);
}

/**
 * The box of a footer button (D3-SCR-070).
 *
 * @param footer - The footer kind.
 * @param id - `previous` or `exit`.
 * @returns The box, or `undefined` for `previous` in a footer that has `Exit` alone.
 */
export function footerBoxOf(footer: MenuFooter, id: string): Box | undefined {
  if (id === FOOTER_EXIT) {
    return footer === "exit" ? EXIT_ALONE : EXIT_WITH_PREVIOUS;
  }
  return id === FOOTER_PREVIOUS && footer === "previousExit" ? PREVIOUS_BOX : undefined;
}

/** The rows of an open drop-down list: how many show, and where the list lies (D3-SCR-073). */
export interface ListGeometry {
  readonly visible: number;
  readonly above: boolean;
  /** The box of the whole list. */
  readonly box: Box;
  /** The height of one row: the height of the control. */
  readonly rowHeight: number;
}

/**
 * Where a drop-down list opens (D3-SCR-073): directly below the control, as wide as it, rows as high
 * as the control, at most 6 rows; a list that would pass y 423 opens above the control.
 *
 * @param control - The box of the control.
 * @param count - The number of choices.
 * @returns The geometry of the list.
 */
export function listGeometryOf(control: Box, count: number): ListGeometry {
  const visible = Math.min(count, LIST_MAX_ROWS);
  const rowHeight = control.bottom - control.top + 1;
  const height = visible * rowHeight;
  const belowTop = control.bottom + 1;
  const above = belowTop + height - 1 > LIST_LIMIT_Y;
  const top = above ? control.top - height : belowTop;
  return {
    visible,
    above,
    box: boxOf(control.left, top, control.right, top + height - 1),
    rowHeight,
  };
}

/**
 * The first visible row of a list after the highlight moved: the window scrolls the least that
 * keeps the highlight visible (D3-SCR-073).
 *
 * @param first - The first visible row before.
 * @param index - The highlighted row.
 * @param visible - The rows that show.
 * @returns The first visible row after.
 */
export function scrolledFirst(first: number, index: number, visible: number): number {
  if (index < first) {
    return index;
  }
  return index >= first + visible ? index - visible + 1 : first;
}
