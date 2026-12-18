import type { MonitorC3Mode } from "@openresus/protocol";

import type { FieldId } from "../menus/field-order.js";
import type { SoftkeySlot } from "../menus/softkey-menu.js";

/**
 * Regions, fields and separators of the screen in the 640 x 480 logical grid (C3-SCR-003 to
 * C3-SCR-006, C3-SCR-018, C3-SCR-025, C3-SCR-026, C3-SCR-041): origin top left, a rectangle is
 * `x`, `y`, `width`, `height` in px.
 */

/** A rectangle in screen px. */
export interface PixelRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The width of the screen (C3-SCR-001). */
export const SCREEN_WIDTH = 640;

/** The screen is 171 mm wide, so a millimetre is 640 / 171 px (C3-SCR-002, C3-SCR-097). */
export const PX_PER_MM = SCREEN_WIDTH / 171;
/** The height of the screen (C3-SCR-001). */
export const SCREEN_HEIGHT = 480;

/** Status/alarm line x 0..639, y 0..24 (C3-SCR-004). */
export const STATUS_LINE: PixelRect = { x: 0, y: 0, width: SCREEN_WIDTH, height: 25 };
/** Softkey line y 456..479 (C3-SCR-004). */
export const SOFTKEY_LINE: PixelRect = { x: 0, y: 456, width: SCREEN_WIDTH, height: 24 };
/** The message line y 407..454 under its 1 px line at y 406; also the instruction line rows (C3-SCR-004, C3-SCR-006). */
export const MESSAGE_BAND: PixelRect = { x: 0, y: 407, width: SCREEN_WIDTH, height: 48 };
/** The 1 px line above the message band (C3-SCR-004). */
export const MESSAGE_TOP_LINE: PixelRect = { x: 0, y: 406, width: SCREEN_WIDTH, height: 1 };
/** The therapy or pacer panel, softkey row included (C3-SCR-006). */
export const PANEL: PixelRect = { x: 0, y: 264, width: SCREEN_WIDTH, height: 216 };

/** A parameter field: 126 x 46 px at y 25..70 (C3-SCR-018). */
function parameterField(x: number): PixelRect {
  return { x, y: 25, width: 126, height: 46 };
}

/** A curve field: 94 px high, x 1..638 (C3-SCR-025, C3-SCR-026). */
function curveField(y: number): PixelRect {
  return { x: 1, y, width: 638, height: 94 };
}

/** Parameter fields at x 1, 129, 257, 385 and 513; curve fields at y 73, 169, 265 and 361. */
const FIELD_RECTS: Readonly<Record<FieldId, PixelRect>> = {
  curve1: curveField(73),
  curve2: curveField(169),
  curve3: curveField(265),
  curve4: curveField(361),
  parameter1: parameterField(1),
  parameter2: parameterField(129),
  parameter3: parameterField(257),
  parameter4: parameterField(385),
  parameter5: parameterField(513),
};

/**
 * The rectangle of a field inside its separators.
 *
 * @param field - A curve or parameter field.
 * @returns The rectangle in screen px.
 */
export function fieldRect(field: FieldId): PixelRect {
  const { [field]: rect } = FIELD_RECTS;
  return rect;
}

/** The curve fields of a mode: four in monitoring mode, two in AED, manual and pacer mode (C3-SCR-025). */
export function curveFieldsOf(mode: MonitorC3Mode): readonly FieldId[] {
  return mode === "monitoring" ? ["curve1", "curve2", "curve3", "curve4"] : ["curve1", "curve2"];
}

/** The five parameter fields, left to right. */
export const PARAMETER_FIELD_IDS: readonly FieldId[] = [
  "parameter1",
  "parameter2",
  "parameter3",
  "parameter4",
  "parameter5",
];

/** The 2 px lines between the parameter fields, x 127, 255, 383 and 511, y 25..70 (C3-SCR-005). */
export const PARAMETER_COLUMN_SEPARATORS: readonly PixelRect[] = [127, 255, 383, 511].map(
  (x): PixelRect => ({ x, y: 25, width: 2, height: 46 }),
);

/**
 * The separators of the screen in `separator` colour (C3-SCR-005, C3-SCR-006): the 2 px lines
 * between the parameter fields and between the curve fields, the 1 px frame at x 0 and x 639, and
 * the 1 px line below the curve area (monitoring mode) or at y 263 above the panel (AED, manual and
 * pacer mode, where the frame stops there).
 *
 * @param mode - The device mode.
 * @returns The rectangles to fill.
 */
export function separatorRects(mode: MonitorC3Mode): readonly PixelRect[] {
  const monitoring = mode === "monitoring";
  const lastRow = monitoring ? 455 : 263;
  const rows = (monitoring ? [71, 167, 263, 359] : [71, 167]).map((y): PixelRect => ({
    x: 0,
    y,
    width: SCREEN_WIDTH,
    height: 2,
  }));
  return [
    ...PARAMETER_COLUMN_SEPARATORS,
    ...rows,
    { x: 0, y: lastRow, width: SCREEN_WIDTH, height: 1 },
    { x: 0, y: 25, width: 1, height: lastRow - 24 },
    { x: 639, y: 25, width: 1, height: lastRow - 24 },
  ];
}

const SLOT_WIDTH = SCREEN_WIDTH / 7;

/**
 * The span of a softkey slot: seven equal slots of 640 / 7 px, slot n spans x
 * round((n - 1) x 91.43)..round(n x 91.43) - 1 (C3-SCR-041).
 *
 * @param slot - The softkey 1 to 7.
 * @returns The first x and the width of the slot.
 */
export function slotSpan(slot: SoftkeySlot): PixelRect {
  const left = Math.round((slot - 1) * SLOT_WIDTH);
  const right = Math.round(slot * SLOT_WIDTH);
  return { x: left, y: SOFTKEY_LINE.y, width: right - left, height: SOFTKEY_LINE.height };
}

/**
 * The centre of a softkey slot (45.7, 137.1, 228.6, 320, 411.4, 502.9, 594.3; C3-SCR-041).
 *
 * @param slot - The softkey 1 to 7.
 * @returns The x of the centre.
 */
export function slotCentre(slot: SoftkeySlot): number {
  return (slot - 0.5) * SLOT_WIDTH;
}

/** The softkeys 1 to 7. */
export const SOFTKEY_SLOTS: readonly SoftkeySlot[] = [1, 2, 3, 4, 5, 6, 7];
