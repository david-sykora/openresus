import type { LayoutRect } from "@openresus/device-sdk";

/**
 * Geometry of the home screen in the 640 x 480 logical grid (L15-SCR-001,
 * L15-SCR-060): the one place for every position and size of the screen. The
 * requirement IDs name the rule each value comes from; a value derived from a
 * range is marked. Positions are written `x a..b, y c..d` in the
 * specification (end exclusive); a text baseline is the end of its `y` range.
 * Panel geometry is in `panel-layout.ts`, the geometry of the vital areas in
 * `vital-layout.ts`.
 */

/** A point in screen px. */
export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/** Logical resolution of the screen (L15-SCR-001). */
export const SCREEN_SURFACE = { width: 640, height: 480 } as const;

/** The status bar, full width (L15-SCR-069). */
export const STATUS_BAR: LayoutRect = { x: 0, y: 0, width: 640, height: 16 };

/** Height of the header band of every vital area (L15-SCR-080, "15-16 px", OQ-227). */
export const HEADER_BAND_HEIGHT = 16;

/** Width of the vital column; the divider is the 1 px line at its right edge (L15-SCR-019). */
export const VITAL_COLUMN_WIDTH = 124;

/** The divider between the vital column and the waveform area (L15-SCR-019). */
export const DIVIDER: LayoutRect = { x: 124, y: 16, width: 1, height: 464 };

/** Time: centred at x 323, baseline at the end of y 3..13 (L15-SCR-011). */
export const TIME_POSITION: ScreenPoint = { x: 323, y: 13 };

/** Heart symbol, 17 x 13 px at x 101..118, y 2..15 (L15-SCR-010). */
export const HEART_BOX: LayoutRect = { x: 101, y: 2, width: 17, height: 13 };

/** Header label of the HR area in the status bar: x 6, baseline at the end of y 4..13 (L15-SCR-069). */
export const HEADER_LABEL_X = 6;

/** Baseline of a header label below the top of its band (L15-SCR-069: y 4..13). */
export const HEADER_BASELINE = 13;

/** Right edge of the unit in a header band (L15-SCR-080). */
export const HEADER_UNIT_RIGHT = 117;

/** The four status tiles: common size and corner (L15-SCR-070). */
export const TILE = { y: 3, width: 50, height: 45, radius: 3, edgeHeight: 1 } as const;

/** Left edge of each status tile (L15-SCR-070). */
export const TILE_X = { wireless: 432, well1: 484, well2: 536, energy: 588 } as const;

/** Id of the vertical gradient of the status tiles (L15-SCR-070). */
export const TILE_GRADIENT_ID = "l15-tile-gradient";

/** Wireless tile: x relative to the tile's left edge x 432, y in screen px (L15-SCR-012). */
export const WIRELESS = {
  /** Indicator: 12 px circle at x 440..452, y 20..32. */
  indicator: { cx: 446 - 432, cy: 26, radius: 6, ringWidth: 2 },
  /** Blue rounded square, 24 x 30 px at x 454..478, y 10..40. */
  square: { x: 454 - 432, y: 10, width: 24, height: 30, radius: 4 },
  /** Radio-wave glyph: a dot with three arcs, 3 px stroke (derived from the square). */
  glyph: { dotX: 460 - 432, dotY: 25, dotRadius: 2.5, arcRadii: [7, 12, 17], strokeWidth: 3 },
  /** Red X over the tile when wireless is disabled: 4 px, corner to corner. */
  cross: { strokeWidth: 4 },
} as const;

/** Battery tile: x relative to the tile's left edge, y in screen px (L15-SCR-071). */
export const BATTERY_TILE = {
  /** Boxed well number: x +6..+18, y 14..34. */
  numberBox: { x: 6, y: 14, width: 12, height: 20 },
  /** Baseline of the well number inside the box (derived from the 13 px digit height). */
  numberBaseline: 28,
  /** Number centre x. */
  numberCentreX: 12,
  /** Battery outline: 17 x 26 px at x +27..+44, y 16..42. */
  body: { x: 27, y: 16, width: 17, height: 26 },
  /** 2 px terminal stub above the body, y 14..16 (derived: centred, 7 px wide). */
  terminal: { x: 32, y: 14, width: 7, height: 2 },
  /** Four bar slots inside the body, bottom first (derived: 2 px margin, 1 px gaps). */
  bars: { x: 29, bottom: 40, width: 13, height: 4.5, pitch: 5.5, count: 4 },
  /** Charge in percent per bar: one bar per about 25 % (L15-SCR-071). */
  percentPerBar: 25,
  /** Question mark of an unrecognised battery: centre x and baseline. */
  questionX: 35.5,
  questionBaseline: 34,
} as const;

/** The mark of an unrecognised battery (L15-SCR-071). */
export const UNRECOGNISED_MARK = "?";

/** Energy tile: x relative to the tile's left edge x 588, y in screen px (L15-SCR-072). */
export const ENERGY_TILE = {
  /** Bolt, in the upper half of the tile: polygon points (derived). */
  bolt: "28,8 18,26 24,26 21,38 33,19 27,19 31,8",
  /** Text centre x and baseline (18 px bold under the bolt, derived). */
  textX: 25,
  textBaseline: 44,
  boltOutlineWidth: 1,
} as const;

/** Lead and size label: right aligned at x 631, y 52..66 (L15-SCR-015, OQ-228). */
export const LEAD_LABEL: ScreenPoint = { x: 631, y: 63 };

/** Waveform channel areas (L15-SCR-016, L15-SCR-017, L15-SCR-018). */
export const CHANNEL_AREAS = {
  channel1: { x: 126, y: 17, width: 514, height: 143 },
  channel2: { x: 126, y: 165, width: 514, height: 115 },
  channel3: { x: 126, y: 285, width: 514, height: 130 },
} as const satisfies Record<string, LayoutRect>;

/** The two message rows, over the lower waveform area (L15-SCR-020). */
export const MESSAGE_ROWS = {
  upper: { x: 163, y: 421, width: 477, height: 28 },
  lower: { x: 163, y: 451, width: 477, height: 27 },
} as const satisfies Record<string, LayoutRect>;

/** Baseline of the message text inside a row (20 px, 14 px cap height, centred in the row, derived). */
export const MESSAGE_BASELINE_OFFSET = 21;

/** Stroke of the speed dial outline: 2 px square corners (L15-SCR-054). */
export const OUTLINE_STROKE = 2;

/** Dash and gap of the outline of a hidden area (L15-SCR-087, OQ-188; derived from the baseline dash). */
export const OUTLINE_DASH = { dash: 6, gap: 4 } as const;

/** The simulated software version shown on the splash screen (OQ-120). */
export const SOFTWARE_VERSION = "1.0.0";

/** Redraw interval of the screen clock in milliseconds; flashing and the time follow it. */
export const SCREEN_TICK_MS = 50;

/** Separator of the menu titles along the path of submenus (L15-SCR-051). */
export const MENU_TITLE_SEPARATOR = " / ";
