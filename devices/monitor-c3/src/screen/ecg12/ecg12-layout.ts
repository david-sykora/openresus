import type { TranslationKey } from "@openresus/i18n";
import { ECG_LEADS } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { ECG12_PREVIEW_SPEED_MM_PER_S } from "../../ecg12/index.js";
import { entryOf } from "../../lookup.js";
import { PARAMETER_COLUMN_SEPARATORS, PX_PER_MM, SCREEN_WIDTH } from "../geometry.js";

import type { PixelRect } from "../geometry.js";

/**
 * The geometry of the diagnostic ECG screen in the 640 x 480 grid (C3-L12-008 to C3-L12-014): the
 * twelve cells, their trace areas, the 1 mV mark, the band and the patient dialog. Origin top left,
 * a rectangle is `x`, `y`, `width`, `height` in px.
 */

/** The first row of the grid and the pitch of its rows (C3-L12-009). */
export const ECG12_GRID_TOP = 73;
export const ECG12_ROW_PITCH = 55;

/** The grid ends above the band: the 1 px line at y 401 and the 4 px strip y 402..405 (C3-L12-009). */
export const ECG12_GRID_LINE_Y = 401;
export const ECG12_STRIP: PixelRect = { x: 0, y: 402, width: SCREEN_WIDTH, height: 4 };

/** The area the grid fills with the `separator` colour before the cells are laid on it: y 73..401. */
export const ECG12_GRID_BASE: PixelRect = {
  x: 0,
  y: ECG12_GRID_TOP,
  width: SCREEN_WIDTH,
  height: ECG12_GRID_LINE_Y + 1 - ECG12_GRID_TOP,
};

/** A cell is 318 x 53 px (C3-L12-009). */
export const ECG12_CELL_SIZE = { width: 318, height: 53 } as const;

/** 234 px are 10 s at 6.25 mm/s: the width of a trace area (C3-L12-012). */
export const ECG12_TRACE_WIDTH = 234;

/** The labels stand at the cell rows +4..+12 (C3-L12-010). */
export const ECG12_LABEL_CAP_TOP = 4;

/** The x positions of a column: the cell at x 1 or x 321, the trace area from x 48 or x 368, the label at x 3 or x 322 (C3-L12-009, C3-L12-010, C3-L12-012). */
interface ColumnX {
  readonly cell: number;
  readonly trace: number;
  readonly label: number;
}

const LEFT_COLUMN: ColumnX = { cell: 1, trace: 48, label: 3 };
const RIGHT_COLUMN: ColumnX = { cell: 321, trace: 368, label: 322 };

/** The baseline of the traces, as an offset from the top of the cell (C3-L12-012). */
export const ECG12_BASELINE_Y = 26;

/** Px per mV at the gain x1: 20 px, so the gains x0.25 to x2 give 5, 10, 20 and 40 px (C3-L12-011, C3-L12-012). */
export const ECG12_PX_PER_MV_AT_X1 = 20;

/** Px per millisecond of the preview sweep: 6.25 mm/s on a screen of 640 / 171 px per mm, 23.392 px/s (C3-L12-012). */
export const ECG12_PX_PER_MS = (ECG12_PREVIEW_SPEED_MM_PER_S * PX_PER_MM) / 1000;

/**
 * The 1 mV mark of the `I` cell: a 1 px line from x 5 to x 25 with the baseline at the cell row +41,
 * rising at x 10 and falling at x 20; the label `1mV` stands at x 6 with capitals at the rows
 * +44..+50 (C3-L12-011).
 */
export const ECG12_MARK = {
  left: 5,
  rise: 10,
  fall: 20,
  right: 25,
  baselineY: 41,
  labelX: 6,
  labelCapTop: 44,
} as const;

/** The QRS markers stand under lead II at the cell rows +47..+51 (C3-L12-013). */
export const ECG12_MARKER_TOP = 47;

/** The no-signal line: 2 px dots and 2 px gaps at the baseline of the cell (C3-L12-019, C3-SCR-033). */
export const ECG12_DOT_PX = 2;
export const ECG12_DOT_PITCH_PX = 4;

/** The text key of the label of each lead (C3-L12-010). */
const LABEL_KEYS: Readonly<Record<EcgLead, TranslationKey>> = {
  I: "device.monitorC3.curve.i",
  II: "device.monitorC3.curve.ii",
  III: "device.monitorC3.curve.iii",
  aVR: "device.monitorC3.curve.aVR",
  aVL: "device.monitorC3.curve.aVL",
  aVF: "device.monitorC3.curve.aVF",
  V1: "device.monitorC3.curve.v1",
  V2: "device.monitorC3.curve.v2",
  V3: "device.monitorC3.curve.v3",
  V4: "device.monitorC3.curve.v4",
  V5: "device.monitorC3.curve.v5",
  V6: "device.monitorC3.curve.v6",
};

/** One cell of the grid. */
export interface Ecg12Cell {
  readonly lead: EcgLead;
  readonly labelKey: TranslationKey;
  /** The cell in screen px. */
  readonly rect: PixelRect;
  /** The trace area inside the cell: where the sweep writes (C3-L12-012). */
  readonly trace: PixelRect;
  /** The x of the label. */
  readonly labelX: number;
}

function cellOf(lead: EcgLead, index: number): Ecg12Cell {
  const column = index < 6 ? LEFT_COLUMN : RIGHT_COLUMN;
  const y = ECG12_GRID_TOP + (index % 6) * ECG12_ROW_PITCH;
  return {
    lead,
    labelKey: entryOf(LABEL_KEYS, lead),
    rect: { x: column.cell, y, ...ECG12_CELL_SIZE },
    trace: { x: column.trace, y, width: ECG12_TRACE_WIDTH, height: ECG12_CELL_SIZE.height },
    labelX: column.label,
  };
}

/** The twelve cells in the order of the 12-lead ECG: `I`..`aVF` down the left column, `V1`..`V6` down the right (C3-L12-010). */
export const ECG12_CELLS: readonly Ecg12Cell[] = ECG_LEADS.map(cellOf);

/** The `I` cell, which carries the 1 mV mark (C3-L12-011). */
export const ECG12_LEAD_I_CELL: Ecg12Cell = cellOf("I", 0);

/** The `II` cell, under which the QRS markers stand (C3-L12-013). */
export const ECG12_LEAD_II_CELL: Ecg12Cell = cellOf("II", 1);

/**
 * The separators of the parameter row that stay in the 12-lead ECG (C3-L12-008): the 2 px lines between
 * the fields, the 1 px frame at x 0 and x 639 beside them, and the 2 px line at y 71..72.
 */
export const ECG12_ROW_SEPARATORS: readonly PixelRect[] = [
  ...PARAMETER_COLUMN_SEPARATORS,
  { x: 0, y: 25, width: 1, height: 46 },
  { x: 639, y: 25, width: 1, height: 46 },
  { x: 0, y: 71, width: SCREEN_WIDTH, height: 2 },
];

/** The band: one block y 406..479; band line 1 is y 406..454 above the softkey line y 456..479 (C3-L12-014). */
export const ECG12_BAND: PixelRect = { x: 0, y: 406, width: SCREEN_WIDTH, height: 74 };

/** Band texts (C3-L12-014): left from x 14, centre on x 279, right-aligned to x 621 (the anchor stands on the column after the last one); capitals at y 423 (bold) and y 425 (regular). */
export const ECG12_BAND_TEXT = {
  leftX: 14,
  centreX: 279,
  centreCapTop: 423,
  rightX: 622,
  sideCapTop: 425,
} as const;

/** The patient dialog (C3-L12-027): the window, its title bar, the rows and their texts. */
export const ECG12_DIALOG = {
  window: { x: 160, y: 160, width: 320, height: 92 },
  titleBar: { x: 160, y: 160, width: 320, height: 24 },
  titleX: 164,
  titleCapTop: 167,
  rows: [
    { x: 168, y: 196, width: 304, height: 20 },
    { x: 168, y: 222, width: 304, height: 20 },
  ],
  labelX: 172,
  valueRightX: 468,
  rowCapOffset: 5,
} as const;

/**
 * The destination dialog (C3-TX-003, OQ-856): the window x 96..543, y 120..399 with a 1 px frame, the title bar y 120..143,
 * the header row y 148..167 and up to 11 rows of 20 px from y 170; the names start at x 104 and the type texts end at x 535.
 */
export const ECG12_DESTINATION = {
  window: { x: 96, y: 120, width: 448, height: 280 },
  titleBar: { x: 96, y: 120, width: 448, height: 24 },
  header: { x: 100, y: 148, width: 440, height: 20 },
  firstRowY: 170,
  rowHeight: 20,
  rowWidth: 440,
  rowX: 100,
  titleX: 100,
  titleCapTop: 127,
  nameX: 104,
  typeRightX: 535,
  rowCapOffset: 5,
} as const;
