import { entryOf } from "../lookup.js";
import { textWidthPx } from "./text-metrics.js";
import { TYPE_CLASSES } from "./typography.js";
import { HEADER_UNIT } from "./window-layout.js";

/**
 * The rows of the NIBP window in the 210 px slot, its bottom field and the cuff size in its header
 * (B8-NBP-001, B8-NBP-005 to B8-NBP-008, B8-SCR-119). 02 fixes the rows, the mode word and the time;
 * `Cuff <p>`, `STAT` and the bar are in OQ-1450; every number has a name here (UI-03).
 */

/** The class of a line of the NIBP window: the larger line in `valueL`, the smaller one in `valueXS` (B8-SCR-119). */
export type NibpRowClass = "valueL" | "valueXS";

/** One line of the NIBP window: its class, its left edge and the first rows of its digits and of its small labels. */
export interface NibpRow {
  readonly typeClass: NibpRowClass;
  readonly left: number;
  readonly valueCapTop: number;
  readonly labelCapTop: number;
}

/** The two lines, from the top of the window: left edges +8 and +34, digits at +57 and +158, labels at +26 and +136 (B8-SCR-119). */
export const NIBP_ROWS = {
  primary: { typeClass: "valueL", left: 8, valueCapTop: 57, labelCapTop: 26 },
  secondary: { typeClass: "valueXS", left: 34, valueCapTop: 158, labelCapTop: 136 },
} as const satisfies Record<"primary" | "secondary", NibpRow>;

/** The mode word stands at +166 and the time of the result ends at +293, capitals at +184 (B8-SCR-119). */
export const NIBP_MODE_LEFT_PX = 166;
export const NIBP_TIME_RIGHT_PX = 293;
export const NIBP_MODE_CAP_TOP = 184;

/** `Cuff <p>`, `STAT` and the bar end 10 px left of the window width (B8-SCR-119, OQ-1450). */
export const NIBP_BOTTOM_RIGHT_INSET_PX = 10;

/** The baseline of `Cuff <p>` and of the bar stands 8 px above the bottom of the window (B8-SCR-119, OQ-1450). */
export const NIBP_BOTTOM_BASELINE_INSET_PX = 8;

/** OQ-1450: the cuff size `Adult` stands this far right of the unit in the header (B8-NBP-001). */
export const NIBP_CUFF_SIZE_GAP_PX = 12;

/** OQ-1450: the bar is as high as the capitals of its texts; its outline is 2 px like the lines of the grid (B8-NBP-007). */
export const NIBP_BAR_HEIGHT_PX = 12;
export const NIBP_BAR_OUTLINE_PX = 2;

/** OQ-1450: the width of the bar, and the distance of the bar from the `0` and from the cycle time. */
export const NIBP_BAR_WIDTH_PX = 96;
export const NIBP_BAR_GAP_PX = 6;

/** OQ-1450: with a bar, `Cuff <p>` stands one line above it, this many px apart from baseline to baseline. */
export const NIBP_CUFF_ROW_PITCH_PX = 20;

/** OQ-1450: `STAT` stands this far left of the cuff field, which is as wide as `Cuff 000`. */
export const NIBP_STAT_GAP_PX = 10;
export const NIBP_CUFF_FIELD_DIGITS = 3;

/** The scale text of the bar at its left end (B8-NBP-007). */
export const NIBP_BAR_ZERO = "0";

/** Where the parts of the bottom field stand in a window, in px from its top-left pixel. */
export interface NibpBottomLayout {
  /** The right edge of the bottom field. */
  readonly right: number;
  /** The baseline of the lowest row: the bar, or the cuff pressure without a bar. */
  readonly baseline: number;
  /** The baseline of the row of `Cuff <p>` and `STAT`. */
  readonly cuffBaseline: number;
  /** The right edge of `STAT`, left of the cuff field. */
  readonly statRight: number;
  /** The right edge of the cycle time text of the bar. */
  readonly barTextRight: number;
  /** The left and right edge of the bar. */
  readonly barLeft: number;
  readonly barRight: number;
  /** The right edge of the `0` at the left end of the bar. */
  readonly zeroRight: number;
}

/**
 * Lays the bottom field out.
 *
 * @param barText - The text right of the bar (`15 min`, `5 min`); empty without a bar.
 * @param cuffFieldText - The widest text of the cuff field (`Cuff 000`), which `STAT` keeps clear of.
 * @param windowWidth - The width of the window.
 * @param windowHeight - The height of the window.
 * @returns The positions.
 */
export function nibpBottomLayoutOf(
  barText: string,
  cuffFieldText: string,
  windowWidth: number,
  windowHeight: number,
): NibpBottomLayout {
  const right = windowWidth - NIBP_BOTTOM_RIGHT_INSET_PX;
  const baseline = windowHeight - NIBP_BOTTOM_BASELINE_INSET_PX;
  const barRight = right - textWidthPx(barText, "winLabel") - NIBP_BAR_GAP_PX;
  const barLeft = barRight - NIBP_BAR_WIDTH_PX;
  return {
    right,
    baseline,
    cuffBaseline: baseline - NIBP_CUFF_ROW_PITCH_PX,
    statRight: right - textWidthPx(cuffFieldText, "winLabel") - NIBP_STAT_GAP_PX,
    barTextRight: right,
    barLeft,
    barRight,
    zeroRight: barLeft - NIBP_BAR_GAP_PX,
  };
}

/**
 * The left edge of the cuff size `Adult` in the header: 12 px right of the centred unit (B8-NBP-001).
 *
 * @param unit - The text of the unit, `mmHg`.
 * @returns The `x` in px from the left edge of the window.
 */
export function nibpCuffSizeLeft(unit: string): number {
  return HEADER_UNIT.centreX + textWidthPx(unit, "winLabel") / 2 + NIBP_CUFF_SIZE_GAP_PX;
}

/** The advance of the first characters of a text: their width and the letter spacing after them. */
function advanceBefore(text: string, count: number, typeClass: NibpRowClass): number {
  return count === 0
    ? 0
    : textWidthPx(text.slice(0, count), typeClass) + entryOf(TYPE_CLASSES, typeClass).trackingPx;
}

/**
 * The centres of the small labels above a NIBP line: each label over its part of the text, the
 * first over the part before the slash, the second over the part after the slash and its space;
 * the mean `M` over the whole text (B8-SCR-119).
 *
 * @param text - The line: `---/---`, `126/ 81`, `126 / 81` or `(96)`.
 * @param left - The left edge of the text.
 * @param labelCount - 1 for `M`, 2 for `SYS` and `DIA`.
 * @param typeClass - The class of the line.
 * @returns The centre of each label.
 */
export function nibpLabelCentres(
  text: string,
  left: number,
  labelCount: number,
  typeClass: NibpRowClass,
): readonly number[] {
  const whole = left + textWidthPx(text, typeClass) / 2;
  const slash = text.indexOf("/");
  if (labelCount < 2 || slash < 0) {
    return [whole];
  }
  const after = text.slice(slash + 1);
  const diastolic = after.trimStart();
  const diastolicAt = slash + 1 + (after.length - diastolic.length);
  return [
    left + textWidthPx(text.slice(0, slash), typeClass) / 2,
    left + advanceBefore(text, diastolicAt, typeClass) + textWidthPx(diastolic, typeClass) / 2,
  ];
}
