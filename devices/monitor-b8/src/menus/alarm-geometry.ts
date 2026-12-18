import type { Place } from "./controls.js";
import type { ControlSize } from "./menu-definition.js";

/**
 * Where the controls of the alarm pages stand (B8-ALM-160 to B8-ALM-185). 02 gives the grid of
 * B8-SCR-071 (controls 158 x 58 px, rows at y 222 + 77.5 r with a row of tabs, 58 px lower with two)
 * but no coordinates for these pages (OQ-1247, OQ-1248, OQ-1249), so each page places its controls on
 * that grid with the working defaults below (OQ-1479 to OQ-1483). Column `x` and row
 * numbers are those of `controls.ts`; a fraction of a row lies between two rows of the grid.
 */

/** A control of the grid: 158 x 58 px (B8-SCR-071). */
export const GRID_SIZE: ControlSize = { width: 158, height: 58 };

/** The top of row 0 and the pitch of the rows with a row of tabs (B8-SCR-071). */
const FIRST_ROW_TOP = 222;
const ROW_PITCH_PX = 77.5;

/**
 * The row of the grid whose top is the given pixel row: a fractional row lies between two rows of
 * the grid (`rowTop` gives `round(222 + 77.5 r)` with a row of tabs), so a pixel top `t` is the row
 * `(t - 222) / 77.5`.
 *
 * @param top - The first pixel row of the box.
 * @returns The row.
 */
export function rowOfTop(top: number): number {
  return (top - FIRST_ROW_TOP) / ROW_PITCH_PX;
}

/** A text of an alarm page stands 8 px right of its box, in a box as high as the capitals of its type class (12 px), so that the top of the box is the cap top (`TextView`). */
export const TEXT_INSET_PX = 8;
export const TEXT_BOX_HEIGHT = 12;

/**
 * A text control at a fixed place: the left edge of its ink and its cap top.
 *
 * @param left - The left edge of the text.
 * @param capTop - The first pixel row of its capitals.
 * @returns The column and the row of its box.
 */
export function textPlace(left: number, capTop: number): Place {
  return { x: left - TEXT_INSET_PX, row: rowOfTop(capTop) };
}

/** `Alarm Limits` (B8-ALM-162 to B8-ALM-166, OQ-1479): seven cards of 66 x 262 px per row at x 30 + 84 i, the two rows at rows 0 and 3.5 of the grid. */
export const BARS_PER_ROW = 7;
export const BAR_FIRST_X = 30;
export const BAR_PITCH_X = 84;
export const BAR_SIZE: ControlSize = { width: 66, height: 262 };
export const BAR_ROW_PITCH = 3.5;

/** The keys below the cards at row 7, 145 x 58 px at x 95, 245 and 395 (5 px apart), and `▶` 66 x 58 px at x 545 (B8-ALM-166, OQ-1479). */
export const LIMIT_BUTTONS_ROW = 7;
export const LIMIT_BUTTONS_X = 95;
export const LIMIT_BUTTON_PITCH_X = 150;
export const LIMIT_BUTTON_SIZE: ControlSize = { width: 145, height: 58 };
export const NEXT_PAGE_X = 545;
export const NEXT_PAGE_SIZE: ControlSize = { width: 66, height: 58 };

/** `Alarm Priorities` (B8-ALM-167, B8-ALM-168, OQ-1480): the group keys at the left, the rows of the list as fields with their labels at x 443. */
export const GROUP_KEYS_X = 12;
export const PRIORITY_LIST_X = 443;

/**
 * `Audible & Visual` (B8-ALM-169): the two keys and the five radio buttons at x 72 (the keys in rows 0
 * and 1, the radio buttons in rows 3 to 7), the three spinners at x 443 (the first two at the tops
 * 277 and 373, the light in row 3), the texts at their left edges and cap tops.
 */
export interface VolumeBlockPlace {
  /** The left edge and the cap top of the section label. */
  readonly labelLeft: number;
  readonly labelCapTop: number;
  /** The first pixel row of the spinner. */
  readonly spinnerTop: number;
}

export const AUDIO_KEYS_X = 72;
export const AUDIO_GROUP_X = 72;
export const AUDIO_RADIO_FIRST_ROW = 3;
export const VOLUME_X = 443;
export const AUDIO_HEADING = { left: 11, capTop: 398 } as const;
export const VOLUME_HEADING = { left: 308, capTop: 226 } as const;
export const VOLUME_HIGH_MEDIUM: VolumeBlockPlace = {
  labelLeft: 317,
  labelCapTop: 253,
  spinnerTop: 277,
};
export const VOLUME_LOW: VolumeBlockPlace = { labelLeft: 317, labelCapTop: 348, spinnerTop: 373 };
export const LIGHT_ROW = 3;

/** The label `Alarm Light`/`%` ends 10 px left of its spinner (x 433), not 6 px (B8-ALM-169). */
export const LIGHT_LABEL_GAP_PX = 10;

/** The box of a text of the page: wide enough for any language, one line of capitals high. */
export const AUDIO_TEXT_SIZE: ControlSize = { width: 300, height: TEXT_BOX_HEIGHT };

/** The `Alarms` tabs of the parameter menus (B8-ALM-182 to B8-ALM-185, OQ-1482): a column is 158 px wide, the columns 198 px apart from x 46. */
export const COLUMN_FIRST_X = 46;
export const COLUMN_PITCH_X = 198;
export const COLUMN_HEADING_ROW = 0;
export const COLUMN_HIGH_ROW = 1;
export const COLUMN_SCALE_ROW = 2;
export const COLUMN_SCALE_SIZE: ControlSize = { width: 158, height: 150 };
export const COLUMN_LOW_ROW = 4;
export const COLUMN_LIST_ROW = 5;
export const COLUMN_DELAYS_ROW = 6;

/** The table of `HR/PR Alarms` (B8-ALM-180, B8-ALM-181, OQ-1483): the heading row 0, the three rows at rows 1 to 3, as wide as the panel. */
export const TABLE_X = 12;
export const TABLE_WIDTH = 621;
export const TABLE_HEADING_ROW = 0;
export const TABLE_ROWS: readonly number[] = [1, 2, 3];
export const TABLE_SOURCE: ControlSize = { width: 200, height: 58 };
export const TABLE_VALUE_X = 216;
export const TABLE_VALUE: ControlSize = { width: 80, height: 58 };
export const TABLE_HIGH_X = 304;
export const TABLE_LOW_X = 420;
export const TABLE_LIMIT: ControlSize = { width: 110, height: 58 };
export const TABLE_ON_X = 536;
export const TABLE_ON: ControlSize = { width: 97, height: 58 };
export const TABLE_SOURCE_ROW = 5;
export const TABLE_DELAYS_ROW = 6;
