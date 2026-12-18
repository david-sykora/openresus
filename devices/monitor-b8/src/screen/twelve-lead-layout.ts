import { CAL_TEXT_GAP_PX } from "./field-layout.js";
import { PERSON_ICON, boxOf } from "./layout.js";
import { CONTROL_HEIGHT, CONTROL_WIDTH } from "./panel-layout.js";
import { MS_PER_SECOND } from "./time-of-day.js";

import type { LeadName } from "../ecg-lead-table.js";
import type { ScreenBox } from "./layout.js";

/**
 * The geometry of the 12-lead view (B8-L12-005, B8-L12-007, B8-L12-008, OQ-1300, OQ-1377, OQ-1488):
 * every position is a named constant (UI-03). Boxes are written as `x a..b, y c..d` with both ends
 * inclusive. The working defaults are listed in OQ-1488.
 */

/** The view spans the screen width from the top of a menu panel: x 0..1279, y 108..856, 1280 x 749 px (B8-L12-005, OQ-1377). */
export const VIEW_BOX: ScreenBox = boxOf(0, 108, 1279, 856);

/**
 * The title of the view: white `menuTitle` with its left ink edge at x 15 and its capitals from y 118;
 * there is no title bar (B8-L12-007). The text starts at x 14: the `1` of `12 Lead Analysis` has a
 * left side bearing of about 1.3 px.
 */
export const VIEW_TITLE = { x: 14, capTop: 118 } as const;

/** The 2 px line under the title, over the key column: x 0..176, y 141..142 (B8-L12-007). */
export const VIEW_TITLE_LINE: ScreenBox = boxOf(0, 141, 176, 142);

/** The key column: keys of 158 x 58 px at x 8, the first at y 163, one every 77.5 px, so that nine end at y 840 (B8-L12-009). */
const KEY_COLUMN_X = 8;
export const KEY_TOP = 163;
const KEY_PITCH = 77.5;

/**
 * The box of a key of the column: the tops are `round(163 + 77.5 slot)`.
 *
 * @param slot - The place in the column, 0 at the top.
 * @returns The box.
 */
export function keyBoxOfSlot(slot: number): ScreenBox {
  return {
    left: KEY_COLUMN_X,
    top: Math.round(KEY_TOP + KEY_PITCH * slot),
    width: CONTROL_WIDTH,
    height: CONTROL_HEIGHT,
  };
}

/** The person icon of the header, 16 x 18 px as in the information area, at x 205, y 135 (B8-L12-007). */
export const HEADER_ICON: ScreenBox = {
  left: 205,
  top: 135,
  width: PERSON_ICON.width,
  height: PERSON_ICON.height,
};

/**
 * The labels `Name:` and `MRN:` of the header, without an outline: where the text starts and the first
 * row of their capitals. The left ink edges are at x 224 and x 203; the capitals `N` and `M` have a
 * left side bearing of about 1.5 px (B8-L12-007).
 */
export const NAME_LABEL = { x: 222, capTop: 143 } as const;
export const MRN_LABEL = { x: 201, capTop: 181 } as const;

/** The message of B8-L12-012 between the two lines, without a field outline: 310 px from the frame's left edge (B8-L12-007, OQ-1488). */
export const MESSAGE_TEXT = { x: 506, capTop: 161 } as const;

/** The light grey frame of the waveform area, 1 px on its outer edge, on a black background: x 196..1254, y 281..839 (B8-L12-007). */
export const WAVE_FRAME: ScreenBox = boxOf(196, 281, 1254, 839);
export const WAVE_FRAME_PX = 1;

/** The columns, rows and cells of the grid: four columns of 2.5 s of 264 px and six rows of 90 px from x 197, y 286 (B8-L12-008, OQ-1301). */
const COLUMN_COUNT = 4;
const GRID_LEFT = 197;
const GRID_TOP = 286;
export const CELL_WIDTH = 264;
const ROW_HEIGHT = 90;

/** The seconds one column and the whole row show (B8-L12-008, OQ-1301). */
export const COLUMN_SECONDS = 2.5;
export const ROW_SECONDS = 10;

/** The leads of the three rows of four columns, row by row (B8-L12-008). */
export const CELL_LEADS: readonly (readonly LeadName[])[] = [
  ["I", "aVR", "V1", "V4"],
  ["II", "aVL", "V2", "V5"],
  ["III", "aVF", "V3", "V6"],
];

/** The leads of the three rhythm rows, over the full width (B8-L12-008). */
export const RHYTHM_LEADS: readonly LeadName[] = ["V1", "II", "V5"];

/** A trace of the grid: its lead, the box it is drawn in and the time it shows. */
export interface TraceCell {
  readonly lead: LeadName;
  /** `cell` for a column of 2.5 s, `rhythm` for a row of 10 s. */
  readonly kind: "cell" | "rhythm";
  readonly box: ScreenBox;
  /** The row of the grid, 0 to 5. */
  readonly row: number;
  /** The column of a cell, 0 to 3; 0 for a rhythm row. */
  readonly column: number;
  /** The time the box shows, in ms. */
  readonly spanMs: number;
}

/** The cell of a lead at a row and column of the grid. */
function cellOf(lead: LeadName, row: number, column: number): TraceCell {
  return {
    lead,
    kind: "cell",
    row,
    column,
    spanMs: COLUMN_SECONDS * MS_PER_SECOND,
    box: {
      left: GRID_LEFT + CELL_WIDTH * column,
      top: GRID_TOP + ROW_HEIGHT * row,
      width: CELL_WIDTH,
      height: ROW_HEIGHT,
    },
  };
}

/** The rhythm row of a lead: the rows follow the three rows of cells. */
function rhythmOf(lead: LeadName, index: number): TraceCell {
  const row = CELL_LEADS.length + index;
  return {
    lead,
    kind: "rhythm",
    row,
    column: 0,
    spanMs: ROW_SECONDS * MS_PER_SECOND,
    box: {
      left: GRID_LEFT,
      top: GRID_TOP + ROW_HEIGHT * row,
      width: CELL_WIDTH * COLUMN_COUNT,
      height: ROW_HEIGHT,
    },
  };
}

/** The twelve cells, row by row, then the three rhythm rows (B8-L12-008). */
export const TRACE_CELLS: readonly TraceCell[] = [
  ...CELL_LEADS.flatMap((leads, row) => leads.map((lead, column) => cellOf(lead, row, column))),
  ...RHYTHM_LEADS.map((lead, index) => rhythmOf(lead, index)),
];

/** The cell of lead `I`, which keeps sweeping while the analysis runs (B8-L12-015). */
export const LEAD_I_CELL: TraceCell = cellOf("I", 0, 0);

/** The baseline of a trace, from the top of its box, and the px per mV: 1 mV is the 34 px of `1x` (B8-ECG-012, B8-L12-008, OQ-1488). */
export const BASELINE_FROM_TOP = 64;
export const PX_PER_MV = 34;

/** The lead label of a cell: white, 8 px right of the cell's left edge, its capitals 18 px below the top of the row (B8-L12-008). */
export const LEAD_LABEL = { x: 8, capTop: 18 } as const;

/**
 * The `1 mV` bar of a row: 7 px wide at x 310..316 (frame left + 114), as high as 1 mV, standing on
 * the baseline (its bottom row is the row above the baseline); its text starts `CAL_TEXT_GAP_PX`
 * right of the bar like the marker of the main screen, so it starts at x 322 and its left ink edge
 * measures about x 323 on the baselines (the target is x 324, 8 px after the last bar column), and
 * it stands on the baseline like it (B8-L12-008, B8-SCR-029).
 */
export const CAL_BAR = { x: 310, width: 7 } as const;
export const CAL_TEXT_X = CAL_BAR.x + CAL_BAR.width + CAL_TEXT_GAP_PX;

/** `Diagnostic (0.56 - 150 Hz)` inside the frame of the report, centred at x 725, its capitals 24 px above the frame's bottom line (B8-L12-017). */
export const REPORT_FILTER = { centreX: 725, capTop: 815 } as const;

/** The speed of the sweeps in px per second: one column per 2.5 s, 264 / 2.5 = 105.6 (OQ-1490). */
export const SWEEP_PX_PER_S = CELL_WIDTH / COLUMN_SECONDS;

/** The fields of `12 Lead Settings`: x 340, the list `Gender` at y 170 and the spinner `Age` at y 248 (B8-L12-024, OQ-1488). */
const SETTINGS_FIELD_X = 340;
const GENDER_TOP = 170;
const AGE_TOP = 248;

/** The box of the list `Gender` (B8-L12-024). */
export const GENDER_BOX: ScreenBox = {
  left: SETTINGS_FIELD_X,
  top: GENDER_TOP,
  width: CONTROL_WIDTH,
  height: CONTROL_HEIGHT,
};

/** The box of the spinner `Age` (B8-L12-024). */
export const AGE_BOX: ScreenBox = {
  left: SETTINGS_FIELD_X,
  top: AGE_TOP,
  width: CONTROL_WIDTH,
  height: CONTROL_HEIGHT,
};

/** The rows of `Saved Reports`: the frame's width, x 196..1253, 36 px high from y 163 (the first key), at most 15 (B8-L12-023, OQ-1491). */
const SAVED_ROWS_LEFT = 196;
const SAVED_ROWS_WIDTH = 1058;
const SAVED_ROWS_TOP = 163;
const SAVED_ROW_HEIGHT = 36;

/** The text of a row stands 12 px from its left edge (OQ-1491). */
export const SAVED_ROW_TEXT_LEFT = 12;

/**
 * The box of a row of `Saved Reports`.
 *
 * @param row - The row, 0 for the newest.
 * @returns The box.
 */
export function savedRowBox(row: number): ScreenBox {
  return {
    left: SAVED_ROWS_LEFT,
    top: SAVED_ROWS_TOP + SAVED_ROW_HEIGHT * row,
    width: SAVED_ROWS_WIDTH,
    height: SAVED_ROW_HEIGHT,
  };
}
