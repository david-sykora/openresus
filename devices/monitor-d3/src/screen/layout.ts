import type { StageSize, SubStageFit } from "@openresus/device-sdk/stage";

import { entryOf } from "../lookup.js";
import { TYPE_CLASSES } from "./typography.js";

import type { TypeClass } from "./typography.js";
import type { JSX } from "solid-js";

/**
 * The logical size of the screen, in screen px (D3-SCR-001): the native 800 x 480 px of the 7-inch
 * panel. The sub-stage draws it into the `screen` element with one scale per axis (`SCREEN_FIT`).
 */
export const SCREEN_SURFACE: StageSize = { width: 800, height: 480 };

/**
 * How the sub-stage fits the surface into the `screen` element (D3-SCR-003): `fill`, one scale per
 * axis and no letterbox, because the `screen` element is about 1.76 : 1 and the 800 x 480 panel
 * grid is 5 : 3, so a logical px is 1.058 times as wide as it is high (OQ-2011).
 */
export const SCREEN_FIT: SubStageFit = "fill";

/** The x of the centre of the screen: the splash wordmark and the shut-down texts are centred on it. */
export const SCREEN_CENTRE_X = 400;

/** A text line of the power screens: the y of its vertical centre and its type class (D3-SCR-084). */
export interface TextLine {
  readonly centreY: number;
  readonly typeClass: TypeClass;
}

/** The splash wordmark: centred on (400, 99), type class `splashWordmark` of D3-SCR-113 (D3-PWR-011). */
export const SPLASH_WORDMARK: TextLine = { centreY: 99, typeClass: "splashWordmark" };

/** A point of the screen, in screen px. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/**
 * The upper edge of the slate-blue band of the splash (D3-PWR-011): a quadratic curve from `start`
 * through (400, 230) to `end`, the middle of the curve being the average of the start, twice the
 * control point and the end. The band is filled from the curve down to the bottom of the screen.
 */
export interface SplashBandEdge {
  readonly start: Point;
  readonly control: Point;
  readonly end: Point;
}

/** The edge of the band: (0, 350), (400, 230) at its middle and (799, 180); the control point is (400.5, 195). */
export const SPLASH_BAND_EDGE: SplashBandEdge = {
  start: { x: 0, y: 350 },
  control: { x: 400.5, y: 195 },
  end: { x: 799, y: 180 },
};

/** `System will shut down`, centred at about y 203 (D3-PWR-020, type class `shutdownText`, D3-SCR-114). */
export const SHUTDOWN_TEXT: TextLine = { centreY: 203, typeClass: "shutdownText" };

/** The count `10 s`, centred at about y 245 (D3-PWR-020, type class `shutdownCount`, D3-SCR-115). */
export const SHUTDOWN_COUNT: TextLine = { centreY: 245, typeClass: "shutdownCount" };

/** `Shutting down...`, centred at about y 240 (D3-PWR-023, type class `shutdownText`). */
export const CLOSING_TEXT: TextLine = { centreY: 240, typeClass: "shutdownText" };

/**
 * The inline style of a text line that spans the screen: its box is as wide as the surface and as
 * high as the em of its type class, so the text is centred on x 400 and on `centreY`. The face, the
 * weight and the size come from the CSS class of the type class (D3-SCR-116).
 *
 * @param line - The line.
 * @returns The style with the position.
 */
export function lineStyle(line: TextLine): JSX.CSSProperties {
  const { emPx } = entryOf(TYPE_CLASSES, line.typeClass);
  return {
    left: "0px",
    width: `${String(SCREEN_SURFACE.width)}px`,
    top: `${String(line.centreY - emPx / 2)}px`,
    height: `${String(emPx)}px`,
    "line-height": `${String(emPx)}px`,
    "text-align": "center",
  };
}

/**
 * The path of the slate-blue band of the splash (D3-PWR-011): the curved edge, then down to the
 * bottom of the screen and back along it, one px further to the right edge so no column stays blank.
 *
 * @returns The `d` attribute of the band.
 */
export function splashBandPath(): string {
  const { start, control, end } = SPLASH_BAND_EDGE;
  const edge = `M${String(start.x)} ${String(start.y)} Q${String(control.x)} ${String(control.y)} ${String(end.x)} ${String(end.y)}`;
  return `${edge} L${String(SCREEN_SURFACE.width)} ${String(end.y)} V${String(SCREEN_SURFACE.height)} H${String(start.x)} Z`;
}

/**
 * The y of the upper edge of the band at an x (D3-PWR-011): the curve evaluated where its x is `x`.
 *
 * @param x - A column from the start to the end of the edge.
 * @returns The y of the edge there.
 */
export function splashBandEdgeY(x: number): number {
  const { start, control, end } = SPLASH_BAND_EDGE;
  const quad = start.x - 2 * control.x + end.x;
  const linear = 2 * (control.x - start.x);
  const constant = start.x - x;
  const root =
    Math.abs(quad) < Number.EPSILON
      ? -constant / linear
      : (-linear + Math.sqrt(linear * linear - 4 * quad * constant)) / (2 * quad);
  const along = 1 - root;
  return along * along * start.y + 2 * along * root * control.y + root * root * end.y;
}

/**
 * A rectangle of the screen by its edges, both ends inclusive, as 02 writes it (`x a..b, y c..d`):
 * the first and the last pixel column and row it covers.
 */
export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

/**
 * Builds a box from its edges.
 *
 * @param left - The first column.
 * @param top - The first row.
 * @param right - The last column.
 * @param bottom - The last row.
 * @returns The box.
 */
export function boxOf(left: number, top: number, right: number, bottom: number): Box {
  return { left, top, right, bottom };
}

/** The width of a box in px: both edges count. */
export function widthOf(box: Box): number {
  return box.right - box.left + 1;
}

/** The height of a box in px: both edges count. */
export function heightOf(box: Box): number {
  return box.bottom - box.top + 1;
}

/** The first row of the main area and the last one (D3-SCR-008). */
export const MAIN_TOP = 47;
export const MAIN_BOTTOM = 424;

/** The top row y 0..44 and its 2 px separator at y 45..46, both across the full width (D3-SCR-007). */
export const TOP_ROW: Box = boxOf(0, 0, 799, 44);
export const TOP_SEPARATOR: Box = boxOf(0, 45, 799, 46);

/** The regions of the top row (README "Screen regions"). */
export const PATIENT_INFO: Box = boxOf(0, 0, 227, 44);
export const ALARM_STATUS: Box = boxOf(228, 0, 271, 44);
export const PHYS_ALARM_AREA: Box = boxOf(272, 0, 519, 44);
export const TECH_ALARM_AREA: Box = boxOf(520, 0, 743, 44);
export const BATTERY_AREA: Box = boxOf(744, 0, 799, 44);

/** The waveform area x 0..533, the 1 px separator at x 534 and the parameter column x 535..799 (D3-SCR-008). */
export const WAVE_AREA_LEFT = 0;
export const WAVE_AREA_RIGHT = 533;
export const PARAM_SEPARATOR_X = 534;
export const PARAM_COLUMN_LEFT = 535;
export const PARAM_COLUMN_RIGHT = 799;

/** The 1 px bottom separator at y 425 (D3-SCR-009) and the bottom row y 426..479. */
export const BOTTOM_SEPARATOR_Y = 425;
export const BOTTOM_ROW: Box = boxOf(0, 426, 799, 479);
export const RUNTIME_AREA: Box = boxOf(0, 426, 114, 479);
export const PROMPT_AREA: Box = boxOf(115, 426, 458, 479);

/** The category: centred on x 37, cap y 6..17 (D3-SCR-021). */
export const CATEGORY_CENTRE_X = 37;
export const CATEGORY_CAP_TOP = 6;

/** The paced symbol: x 82..101, y 2..19, about 20 x 18 px (D3-SCR-022). */
export const PACED_SYMBOL: Box = boxOf(82, 2, 101, 19);
/** The can's outline and corners, and the heart inside it: its offset from the box corner and its scale from the 23 x 18 px heart. */
export const PACED_OUTLINE_PX = 2;
export const PACED_RADIUS = 5;
export const PACED_HEART_OFFSET = 5;
export const PACED_HEART_SCALE = 0.4;

/** Date and time: left at x 3, digits y 27..40 (D3-SCR-023). */
export const DATE_TIME_X = 3;
export const DATE_TIME_CAP_TOP = 27;

/** The alarm status symbol: x 235..268, y 6..39 (34 x 34), corners 4 px (D3-SCR-024). */
export const ALARM_SYMBOL: Box = boxOf(235, 6, 268, 39);
export const ALARM_SYMBOL_RADIUS = 4;

/** The physiological alarm box and the technical alarm box, their texts and the cut (D3-SCR-025 to D3-SCR-027). */
export const PHYS_BOX: Box = boxOf(272, 3, 518, 41);
export const TECH_BOX: Box = boxOf(520, 1, 743, 44);
export const PHYS_TEXT_X = 280;
export const PHYS_STATUS_TEXT_X = 272;
export const TECH_TEXT_X = 528;
export const TOP_MESSAGE_CAP_TOP = 15;
export const ALARM_TEXT_CUT_INSET = 4;

/** The battery symbol (D3-SCR-028): the 2 px outline of the body, the terminal and the segments. */
export const BATTERY_BODY: Box = boxOf(747, 13, 792, 32);
export const BATTERY_TERMINAL: Box = boxOf(793, 18, 797, 27);
export const BATTERY_OUTLINE_PX = 2;
export const BATTERY_SEGMENTS_LEFT = 751;
export const BATTERY_SEGMENTS_TOP = 17;
export const BATTERY_SEGMENTS_BOTTOM = 28;
export const BATTERY_SEGMENT_WIDTH = 6;
export const BATTERY_SEGMENT_GAP = 2;

/** The runtime: left at x 21, digits y 434..470 (D3-SCR-051). */
export const RUNTIME_X = 21;
export const RUNTIME_CAP_TOP = 434;

/** The prompt area text: left at x 158, cap top y 455, cut at x 458 (D3-SCR-052). */
export const PROMPT_TEXT_X = 158;
export const PROMPT_CAP_TOP = 455;
export const PROMPT_CUT_X = 458;

/** The three soft-key label slots, y 431..476 (D3-SCR-053). */
export const SOFT_LABEL_SLOTS: readonly [Box, Box, Box] = [
  boxOf(464, 431, 565, 476),
  boxOf(579, 431, 680, 476),
  boxOf(694, 431, 795, 476),
];
/** The corner radii of a label shape: the top corners 5 px, the bottom corners square (D3-SCR-053). */
export interface CornerRadii {
  readonly top: number;
  readonly bottom: number;
}
export const SOFT_LABEL_CORNERS: CornerRadii = { top: 5, bottom: 0 };
/** The distance of the two lines of a two-line label (D3-SCR-054) and the outline of a selected label (D3-SCR-055). */
export const SOFT_LABEL_LINE_PITCH = 23;
export const SOFT_LABEL_SELECTED_EDGE_PX = 3;

/** The brightness overlay: opacity max(0, 0.4 - 0.05 n) = 0.05 x (8 - n) for the level n, 1 to 10 (D3-SCR-079). */
export const BRIGHTNESS_BASE_OPACITY = 0.4;
export const BRIGHTNESS_STEP_OPACITY = 0.05;
