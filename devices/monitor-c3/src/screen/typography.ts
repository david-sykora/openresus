import { entryOf } from "../lookup.js";

/**
 * The text classes of the screen (C3-SCR-086 to C3-SCR-092): the face, the em size in px and the
 * cap or digit height of the specification. Every text of the screen names one of them.
 */

/** The three bundled faces (C3-SCR-094): Noto Sans Regular and Bold, and ExtraCondensed Bold for values. */
export type FontFace = "regular" | "bold" | "value";

/** One text class. */
export interface TextStyle {
  readonly face: FontFace;
  /** em size in px. */
  readonly sizePx: number;
  /** Cap or digit height in px. */
  readonly heightPx: number;
}

/** The ID of a text class. */
export type TextClassId =
  | "text"
  | "menuItem"
  | "message"
  | "label"
  | "dialogTitle"
  | "unit"
  | "value"
  | "bigValue"
  | "wordmark"
  | "nibpTitle"
  | "nibpUnit"
  | "nibpScaleLabel"
  | "nibpResult"
  | "nibpMap"
  | "nibpLine"
  | "nibpIndicator"
  | "nibpTrendFirst"
  | "nibpTrendRow"
  | "nibpFieldIndicator"
  | "panelTitle"
  | "panelCaps"
  | "panelCaption"
  | "panelEnergy"
  | "panelEnergyUnit"
  | "panelCounter"
  | "pacerValue"
  | "pacerUnit";

/** The text classes by ID. */
export const TEXT_STYLES: Readonly<Record<TextClassId, TextStyle>> = {
  /** C3-SCR-086: status-line texts and time; softkey labels; menu rows; message side texts. */
  text: { face: "regular", sizePx: 15, heightPx: 11 },
  /** C3-SCR-087: main-menu and submenu items. */
  menuItem: { face: "regular", sizePx: 20, heightPx: 14 },
  /** C3-SCR-088: message-line main text. */
  message: { face: "bold", sizePx: 21, heightPx: 15 },
  /** C3-SCR-089: parameter label; curve label. */
  label: { face: "bold", sizePx: 13, heightPx: 9 },
  /** C3-L12-027: the title of the 12-lead ECG patient dialog, bold with capitals of 11 px (the size of the regular text class). */
  dialogTitle: { face: "bold", sizePx: 15, heightPx: 11 },
  /** C3-SCR-090: units, limits, `1mV`, the second line of a curve label. */
  unit: { face: "regular", sizePx: 10, heightPx: 7 },
  /** C3-SCR-091: value in a parameter field (`60` = 33 x 28 px). */
  value: { face: "value", sizePx: 39, heightPx: 28 },
  /** C3-SCR-092: NIBP systolic/diastolic and MAP. */
  bigValue: { face: "value", sizePx: 19, heightPx: 14 },
  /** The neutral wordmark of the splash screen and the shutdown image (C3-PWR-011, OQ-530). */
  wordmark: { face: "bold", sizePx: 40, heightPx: 29 },
  /**
   * The texts of the NIBP user interface (C3-NBP-002): the specification gives the
   * boxes; the sizes are chosen to fill them (OQ-759).
   */
  nibpTitle: { face: "bold", sizePx: 24, heightPx: 17 },
  nibpUnit: { face: "regular", sizePx: 22, heightPx: 16 },
  nibpScaleLabel: { face: "regular", sizePx: 14, heightPx: 10 },
  nibpResult: { face: "value", sizePx: 74, heightPx: 53 },
  nibpMap: { face: "value", sizePx: 22, heightPx: 16 },
  nibpLine: { face: "regular", sizePx: 18, heightPx: 13 },
  nibpIndicator: { face: "regular", sizePx: 13, heightPx: 9 },
  nibpTrendFirst: { face: "regular", sizePx: 25, heightPx: 18 },
  nibpTrendRow: { face: "regular", sizePx: 15, heightPx: 11 },
  /** The framed R-wave indicator in the NIBP field is 31 x 7 px (OQ-765). */
  nibpFieldIndicator: { face: "regular", sizePx: 7, heightPx: 5 },
  /**
   * The therapy panel (C3-AED-012 to C3-AED-018): the specification gives cap and digit heights,
   * the sizes are chosen to give them (OQ-773): the title about 14 px, the sync captions about
   * 10 px, the box captions about 9 px, the energy digits about 60 px with a `J` of about 20 px and
   * the counters about 12 px.
   */
  panelTitle: { face: "bold", sizePx: 20, heightPx: 14 },
  panelCaps: { face: "bold", sizePx: 14, heightPx: 10 },
  panelCaption: { face: "regular", sizePx: 12, heightPx: 9 },
  panelEnergy: { face: "value", sizePx: 84, heightPx: 60 },
  panelEnergyUnit: { face: "value", sizePx: 28, heightPx: 20 },
  panelCounter: { face: "value", sizePx: 17, heightPx: 12 },
  /**
   * The value boxes of the pacer panel (C3-PAC-011, C3-PAC-012): large condensed digits about 54 px
   * high and the smaller bold unit, whose `mA` is about 50 px and `/min` about 69 px wide; the
   * sizes are chosen to give them (OQ-773 analogy).
   */
  pacerValue: { face: "value", sizePx: 76, heightPx: 54 },
  pacerUnit: { face: "bold", sizePx: 30, heightPx: 21 },
};

/**
 * The baseline of a text whose capitals start at a row: the specification states cap heights as
 * runs of rows (`cap 11 px at y 6..16`), and the baseline is the edge below the last row.
 *
 * @param capTop - The first row of the capitals or digits.
 * @param textClass - The text class, which gives the height.
 * @returns The `y` of the baseline.
 */
export function baselineOf(capTop: number, textClass: TextClassId): number {
  return capTop + entryOf(TEXT_STYLES, textClass).heightPx;
}
