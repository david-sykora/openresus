import { textWidthPx } from "./text-metrics.js";

import type { WindowId } from "../machine/index.js";
import type { TypeClass } from "./typography.js";

/**
 * Positions inside a parameter window (B8-SCR-038, B8-SCR-048, B8-SCR-119). Offsets are relative
 * to the top-left pixel of the window; a window has no outline of its own, so nothing is counted
 * from an outline (B8-SCR-009). The y positions of capitals are the first row of the capitals.
 */

/** The label at +4, +6 (B8-SCR-038). */
export const HEADER_LABEL = { x: 4, capTop: 6 } as const;

/** The unit is centred on x +90, its capitals at +6 (B8-SCR-038). */
export const HEADER_UNIT = { centreX: 90, capTop: 6 } as const;

/** The high limit ends this far left of the window width; the capitals of the limits are at +6 (B8-SCR-039). */
export const LIMITS_RIGHT_INSET_PX = 8;
export const LIMITS_CAP_TOP = 6;

/**
 * The limit separator: three rectangles on whole pixels, 8 px wide in all (a low stroke of 3 px, a
 * vertical stroke of 2 px and a high stroke of 3 px, each 2 px thick), with 1 px of space before
 * it and 5 px after it (B8-SCR-040).
 */
export const GLYPH_ARM_PX = 3;
export const GLYPH_STROKE_PX = 2;
export const GLYPH_WIDTH_PX = 2 * GLYPH_ARM_PX + GLYPH_STROKE_PX;
export const GLYPH_SPACE_BEFORE_PX = 1;
export const GLYPH_SPACE_AFTER_PX = 5;

/** The gap between a sub-value prefix (`SYS`) and the low limit: the width of a space of the face (OQ-1427). */
export const PREFIX_GAP_PX = 4;

/** The alarm-off symbol: 14 x 14 px, 6 px left of the limits (B8-SCR-041). */
export const BELL_SIZE_PX = 14;
export const BELL_GAP_PX = 6;

/** The top of the bell: its middle on the middle of the capitals of the header (OQ-1427). */
export const BELL_TOP = 5;

/** The value area starts at +26 and ends 2 px above the bottom of the window (B8-SCR-042). */
export const VALUE_AREA_TOP = 26;
export const VALUE_AREA_BOTTOM_INSET_PX = 2;

/** The windows whose main value is centred on a fixed x (B8-SCR-119). */
export type MainValueWindowId = Extract<WindowId, "hr" | "spo2" | "co2" | "temp">;

/** The x the main value of a window is centred on: `---`, two and three digits alike (B8-SCR-119, OQ-1368). */
export const MAIN_VALUE_CENTRE_X: Readonly<Record<MainValueWindowId, number>> = {
  hr: 173,
  spo2: 182,
  co2: 173,
  temp: 263,
};

/** The first row of the digits in the SpO2 window, which has the PR line below the value (B8-SCR-119, OQ-1368). */
export const SPO2_VALUE_CAP_TOP = 60;

/** The label `Et` ends this far left of a two-digit value, its capitals on the top of the digits (B8-SCR-119). */
export const VALUE_LABEL_GAP_PX = 8;

/** The two digits whose width places the label `Et` (B8-SCR-119). */
const ET_REFERENCE_VALUE = "00";

/** The lines `PR`, `Fi` and `RR`: the baseline of the lowest line is this far above the bottom of the window (B8-SCR-119). */
export const LINE_BASELINE_INSET_PX = 14;

/** The distance between the baselines of `Fi` and `RR` (OQ-1368). */
export const SECONDARY_LINE_PITCH_PX = 31;

/** `Fi` is left-aligned at +8 (B8-SCR-119, OQ-1368). */
export const FI_LINE_LEFT_PX = 8;

/** The gap between two parts of a line, between their advance boxes (B8-SCR-119). */
export const LINE_PART_GAP_PX = 18;

/** The padding of the priority fill around the digits of a window in alarm (B8-SCR-045, OQ-1370). */
export const ALARM_FILL_PADDING_PX = 4;

/** The source label `ECG` or `Pleth` of the HR window stands at +23, its baseline 3 px above the baseline of the digits (B8-SCR-119). */
export const SOURCE_LABEL_LEFT_PX = 23;
export const SOURCE_LABEL_ABOVE_BASELINE_PX = 3;

/** The beat heart of a window is 12 x 10 px (B8-SCR-119); the drawing of `BeatHeart` fills this box. */
export const WINDOW_HEART = { width: 12, height: 10 } as const;

/** The last column and the first row of the beat heart of the HR window: x +297..+308, y +26..+35, under the right end of the limits (OQ-1369). */
const HR_HEART_RIGHT_PX = 308;
const HR_HEART_TOP_PX = 26;

/** The place of the beat heart of the HR window, from its size (B8-SCR-119, OQ-1369). */
export const HR_HEART = {
  left: HR_HEART_RIGHT_PX + 1 - WINDOW_HEART.width,
  top: HR_HEART_TOP_PX,
} as const;

/** The beat heart of the SpO2 window stands at +8, level with the top of the digits (B8-SCR-119, OQ-1438). */
export const SPO2_HEART_LEFT_PX = 8;

/** The beat heart of the ECG menu is 16 x 14 px (B8-ECG-051). */
export const HEART = { width: 16, height: 14 } as const;

/**
 * The signal indicator of the SpO2 window: three vectors of 8 x 8 px (strokes of 2 px) at +51, the first top 48 px
 * below the top of the digits, the others 17.5 px apart, rounded half up (B8-SPO-001, B8-SCR-119).
 */
/** The asterisk is a square of 8 px with strokes of 2 px (B8-SCR-119). */
export const STAR_SIZE_PX = 8;
export const STAR_STROKE_PX = 2;
export const STARS_LEFT_PX = 51;
export const STARS_FIRST_TOP_BELOW_DIGITS_PX = 48;
export const STARS_PITCH_PX = 17.5;

/** The signal indicator has three positions (B8-SPO-001). */
export const STAR_POSITIONS = 3;

/** The first row of the digits of a value that is centred vertically in the value area (B8-SCR-042). */
export function valueCapTop(windowHeight: number, capPx: number): number {
  const area = windowHeight - VALUE_AREA_BOTTOM_INSET_PX - VALUE_AREA_TOP;
  return Math.round(VALUE_AREA_TOP + (area - capPx) / 2);
}

/**
 * The first row of the digits of the main value of a window (B8-SCR-119): centred vertically in
 * the value area, except in the SpO2 window, where it stands at +60.
 *
 * @param id - The window.
 * @param windowHeight - The height of the window.
 * @param capPx - The height of the digits.
 * @returns The row from the top of the window.
 */
export function mainValueCapTop(
  id: MainValueWindowId,
  windowHeight: number,
  capPx: number,
): number {
  return id === "spo2" ? SPO2_VALUE_CAP_TOP : valueCapTop(windowHeight, capPx);
}

/** The baseline of the lowest line of a window of a height (B8-SCR-119). */
export function lineBaseline(windowHeight: number): number {
  return windowHeight - LINE_BASELINE_INSET_PX;
}

/** The type classes that a main value is set in. */
export type MainValueClass = Extract<TypeClass, "valueXL" | "valueS">;

/** The right edge of the label `Et`: 8 px left of the left edge of a two-digit EtCO2 value centred on +173 (B8-SCR-119). */
export function etLabelRight(): number {
  return (
    MAIN_VALUE_CENTRE_X.co2 - textWidthPx(ET_REFERENCE_VALUE, "valueXL") / 2 - VALUE_LABEL_GAP_PX
  );
}
