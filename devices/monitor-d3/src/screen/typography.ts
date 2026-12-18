import { entryOf } from "../lookup.js";

/**
 * The 29 type classes of the screen (D3-SCR-089 to D3-SCR-115, D3-SCR-126, D3-SCR-127): the face, the em size and the
 * digit or cap height that 02 gives. The CSS classes of `fonts.module.css` set the family, the
 * weight and the size of the same names; the height places the baseline of a text whose capitals
 * or digits start at a row (02: "digits y 27..40").
 */

/** The three bundled faces (D3-SCR-116): `value` is ExtraCondensed Bold, `text` Condensed Bold, `message` Condensed Medium. */
export type FontFace = "value" | "text" | "message";

/** The name of a type class (D3-SCR-089 to D3-SCR-115, D3-SCR-126, D3-SCR-127). */
export type TypeClass =
  | "valueXL"
  | "valueL"
  | "valueM"
  | "valueS"
  | "valueXS"
  | "runtime"
  | "energyLarge"
  | "pacerValue"
  | "therapyPrompt"
  | "therapyMode"
  | "therapyInfo"
  | "therapyInfoValue"
  | "windowLabel"
  | "windowStatus"
  | "topLabel"
  | "dateTime"
  | "topMessage"
  | "waveLabel"
  | "blockLabel"
  | "prompt"
  | "softKey"
  | "menuTitle"
  | "menuItem"
  | "dialogText"
  | "splashWordmark"
  | "shutdownText"
  | "shutdownCount"
  | "cprCountdown"
  | "therapySubPrompt";

/**
 * The horizontal scale of each face (D3-SCR-121): 0.78 for the bundled ExtraCondensed Bold of the
 * values, 0.94 for Condensed Medium and 1.0 for the bold text face. A text is drawn with
 * the scale of its face about its anchor `x`; heights, baselines and anchors do not change.
 */
export const FACE_WIDTH_SCALE: Readonly<Record<FontFace, number>> = {
  value: 0.78,
  message: 0.94,
  text: 1,
};

/** One type class. */
export interface TypeSpec {
  readonly face: FontFace;
  /** The em size in px: the height divided by 0.714, rounded. */
  readonly emPx: number;
  /** The cap height (digit height for the value classes) in px. */
  readonly heightPx: number;
  /** A horizontal scale of the class itself, where the text differs from its face's rule (D3-SCR-121, OQ-2488). */
  readonly widthScale?: number;
}

/** The type classes by name. */
export const TYPE_CLASSES: Readonly<Record<TypeClass, TypeSpec>> = {
  /** D3-SCR-089: HR in an `ecgBlock` of 110 px or more. */
  valueXL: { face: "value", emPx: 98, heightPx: 70 },
  /** D3-SCR-090: HR in Monitor mode, SpO2, CO2 value, NIBP cuff pressure. */
  valueL: { face: "value", emPx: 70, heightPx: 50 },
  /** D3-SCR-091: PR, NIBP systolic and diastolic. */
  valueM: { face: "value", emPx: 57, heightPx: 41 },
  /** D3-SCR-092: `awRR` and FiCO2 values, `PVCs` value. */
  valueS: { face: "value", emPx: 36, heightPx: 26 },
  /** D3-SCR-093: NIBP mean in parentheses, NIBP result time. */
  valueXS: { face: "value", emPx: 22, heightPx: 16 },
  /** D3-SCR-094: runtime. */
  runtime: { face: "value", emPx: 52, heightPx: 37 },
  /** D3-SCR-095: selected energy. */
  energyLarge: { face: "value", emPx: 97, heightPx: 69 },
  /** D3-SCR-096: pacer rate and output digits. */
  pacerValue: { face: "value", emPx: 78, heightPx: 56 },
  /** D3-SCR-097: therapy prompts (`Select Energy: (J)`, `Analyzing,`). */
  therapyPrompt: { face: "text", emPx: 38, heightPx: 27 },
  /** D3-SCR-098: `Manual`, `AED`. */
  therapyMode: { face: "message", emPx: 34, heightPx: 24 },
  /** D3-SCR-099: `Energy:`, `Shocks:`. */
  therapyInfo: { face: "message", emPx: 25, heightPx: 18 },
  /** D3-SCR-100: `200J`, shock count. */
  therapyInfoValue: { face: "message", emPx: 34, heightPx: 24 },
  /** D3-SCR-101: `Demand Mode`, `Fixed Mode`, `Pacer Rate`, `Pacer Output`, `ppm`, `mA`. */
  windowLabel: { face: "message", emPx: 20, heightPx: 14 },
  /** D3-SCR-102: pacer status (`Pacing`). */
  windowStatus: { face: "message", emPx: 24, heightPx: 17 },
  /** D3-SCR-103: patient category. */
  topLabel: { face: "text", emPx: 17, heightPx: 12 },
  /** D3-SCR-104: date and time. */
  dateTime: { face: "message", emPx: 20, heightPx: 14 },
  /** D3-SCR-105: alarm messages, status texts, prompt messages of the top row. */
  topMessage: { face: "message", emPx: 20, heightPx: 14 },
  /** D3-SCR-106: row labels, calibration label, CO2 scale numbers. */
  waveLabel: { face: "message", emPx: 17, heightPx: 12 },
  /** D3-SCR-107: block labels, units, limits, secondary labels (`awRR`, `Fi`, `Cuff`). */
  blockLabel: { face: "message", emPx: 17, heightPx: 12 },
  /** D3-SCR-108: prompt area. */
  prompt: { face: "message", emPx: 17, heightPx: 12 },
  /** D3-SCR-109: soft-key labels. */
  softKey: { face: "message", emPx: 20, heightPx: 14 },
  /** D3-SCR-110: panel and dialog titles. */
  menuTitle: { face: "text", emPx: 18, heightPx: 13 },
  /** D3-SCR-111: item labels, field values, footer buttons, list rows. */
  menuItem: { face: "message", emPx: 20, heightPx: 14 },
  /** D3-SCR-112: dialog messages. */
  dialogText: { face: "text", emPx: 31, heightPx: 22 },
  /** D3-SCR-113: wordmark of the splash. */
  splashWordmark: { face: "text", emPx: 40, heightPx: 29 },
  /** D3-SCR-114: `System will shut down`, `Shutting down...`. */
  shutdownText: { face: "text", emPx: 24, heightPx: 17 },
  /** D3-SCR-115: the count `10 s`. */
  shutdownCount: { face: "text", emPx: 36, heightPx: 26 },
  /** D3-SCR-126: the CPR countdown (own width scale, OQ-2488). */
  cprCountdown: { face: "value", emPx: 84, heightPx: 60, widthScale: 0.73 },
  /** D3-SCR-127: `Charging to <E> J` of the AED window (own width scale, OQ-2488). */
  therapySubPrompt: { face: "message", emPx: 31, heightPx: 22, widthScale: 1.08 },
};

/**
 * The baseline of a text whose capitals or digits start at a row: 02 gives the first row of the
 * capitals, the baseline is the edge below the last one.
 *
 * @param capTop - The first row of the capitals or digits.
 * @param typeClass - The type class, which gives the height.
 * @returns The `y` of the baseline.
 */
export function baselineOf(capTop: number, typeClass: TypeClass): number {
  return capTop + entryOf(TYPE_CLASSES, typeClass).heightPx;
}

/**
 * The horizontal scale of a type class: the scale of its face (D3-SCR-121), or its own scale where
 * the class has one (D3-SCR-126, D3-SCR-127).
 *
 * @param typeClass - The type class.
 * @returns The scale, 0.78 for the value face, 0.94 for the message face, 1 for the text face.
 */
export function widthScaleOf(typeClass: TypeClass): number {
  const spec = entryOf(TYPE_CLASSES, typeClass);
  return spec.widthScale ?? entryOf(FACE_WIDTH_SCALE, spec.face);
}

/**
 * The em of a type class as it counts for the width of a glyph run: the em size times the face scale,
 * so that an advance in em (`VALUE_DIGIT_EM`) gives the drawn width in px (D3-SCR-121).
 *
 * @param typeClass - The type class.
 * @returns The drawn width of one em in px.
 */
export function drawnEmOf(typeClass: TypeClass): number {
  return entryOf(TYPE_CLASSES, typeClass).emPx * widthScaleOf(typeClass);
}
