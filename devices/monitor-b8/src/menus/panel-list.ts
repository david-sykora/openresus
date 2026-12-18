/** An open drop-down list shows at most five rows (B8-SCR-086). */
export const LIST_VISIBLE_ROWS = 5;

/**
 * Keeps a number inside a range.
 *
 * @param value - The number.
 * @param low - The lowest allowed value.
 * @param high - The highest allowed value; `low` when it is below it.
 * @returns The number inside the range.
 */
export function clamp(value: number, low: number, high: number): number {
  return Math.min(Math.max(value, low), Math.max(low, high));
}

/**
 * The first row of the visible window of a list that opens at a row: the row is the first visible
 * one, unless fewer than four rows follow it, and then the last five rows show (B8-SCR-086).
 *
 * @param row - The row that must be the first visible one.
 * @param count - The number of rows of the list.
 * @returns The first visible row.
 */
export function scrollToShow(row: number, count: number): number {
  return clamp(row, 0, count - LIST_VISIBLE_ROWS);
}

/**
 * The first visible row after the highlight moved: the window moves only as far as needed to keep
 * the highlighted row inside it (B8-SCR-087).
 *
 * @param scroll - The first visible row before.
 * @param highlight - The highlighted row.
 * @param count - The number of rows of the list.
 * @returns The first visible row.
 */
export function scrollToFollow(scroll: number, highlight: number, count: number): number {
  if (highlight < scroll) {
    return highlight;
  }
  return highlight >= scroll + LIST_VISIBLE_ROWS
    ? clamp(highlight - (LIST_VISIBLE_ROWS - 1), 0, count - LIST_VISIBLE_ROWS)
    : scroll;
}
