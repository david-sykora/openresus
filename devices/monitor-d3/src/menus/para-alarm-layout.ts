import { entryOf } from "../lookup.js";
import { boxOf } from "../screen/layout.js";

import type { Box } from "../screen/layout.js";

/**
 * The geometry of the `Para. Alarm` table (D3-ALM-217, OQ-2479), in screen px inside the body
 * (x 1..798, y 228..423) above the footer.
 */

/** The columns of the cells. */
export type TableColumn = "onOff" | "level" | "record" | "high" | "low";

/** The cap top of the column headings (type class `menuItem` in `menuText`). */
export const TABLE_HEADER_CAP_TOP = 241;

/** The x at which the heading `Parameter` and the parameter names start. */
export const TABLE_LABEL_X = 68;

/** The centres of the columns: headings and values are centred on them. */
export const TABLE_COLUMN_CENTRES: Readonly<Record<TableColumn, number>> = {
  onOff: 231,
  level: 343,
  record: 455,
  high: 568,
  low: 681,
};

/** The half width of a cell box: the box is the column centre plus and minus this many px (104 px wide). */
export const TABLE_CELL_HALF_WIDTH = 52;

/** The two row bars of a page, both ends inclusive: x 64..739, y 270..300 and y 304..334 (31 px high, pitch 34). */
export const TABLE_ROW_BARS: readonly [Box, Box] = [
  boxOf(64, 270, 739, 300),
  boxOf(64, 304, 739, 334),
];
const [FIRST_BAR, SECOND_BAR] = TABLE_ROW_BARS;

/** The clearance in px between a parameter name and the first cell; a wider name is narrowed to fit (UI-34). */
const NAME_CELL_GAP = 3;

/** The widths the headings and the parameter names may take (UI-34): a column, and the space left of the first cell. */
export const TABLE_HEADING_FIT = 2 * TABLE_CELL_HALF_WIDTH;
export const TABLE_NAME_FIT =
  TABLE_COLUMN_CENTRES.onOff - TABLE_CELL_HALF_WIDTH - TABLE_LABEL_X - NAME_CELL_GAP;

/** The control row: y 342..374. */
export const CONTROL_ROW_TOP = 342;
export const CONTROL_ROW_BOTTOM = 374;

/** The one `Prev/Next` button x 68..269 and its two arrow parts at its ends, x 68..99 and 238..269. */
export const PREV_NEXT_BUTTON: Box = boxOf(68, CONTROL_ROW_TOP, 269, CONTROL_ROW_BOTTOM);
export const ARROW_UP_BOX: Box = boxOf(68, CONTROL_ROW_TOP, 99, CONTROL_ROW_BOTTOM);
export const ARROW_DOWN_BOX: Box = boxOf(238, CONTROL_ROW_TOP, 269, CONTROL_ROW_BOTTOM);
/** The box between the arrow parts that `Prev/Next` is centred in. */
export const PREV_NEXT_BOX: Box = boxOf(
  ARROW_UP_BOX.right + 1,
  CONTROL_ROW_TOP,
  ARROW_DOWN_BOX.left - 1,
  CONTROL_ROW_BOTTOM,
);

/** The two buttons of the control row. */
export const AUTO_LIMITS_BOX: Box = boxOf(305, CONTROL_ROW_TOP, 498, CONTROL_ROW_BOTTOM);
export const DEFAULTS_BOX: Box = boxOf(538, CONTROL_ROW_TOP, 735, CONTROL_ROW_BOTTOM);

/**
 * The bar of a row of a page.
 *
 * @param pageRow - The row on the page, 0 or 1.
 * @returns The bar of the row.
 */
export function rowBarOf(pageRow: number): Box {
  return pageRow === 0 ? FIRST_BAR : SECOND_BAR;
}

/**
 * The box of a cell: the column centre plus and minus 52 px on the row bar.
 *
 * @param pageRow - The row on the page, 0 or 1.
 * @param column - The column.
 * @returns The box of the cell.
 */
export function cellBoxOf(pageRow: number, column: TableColumn): Box {
  const bar = rowBarOf(pageRow);
  const centre = entryOf(TABLE_COLUMN_CENTRES, column);
  return boxOf(
    centre - TABLE_CELL_HALF_WIDTH,
    bar.top,
    centre + TABLE_CELL_HALF_WIDTH - 1,
    bar.bottom,
  );
}
