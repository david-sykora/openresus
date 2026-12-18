import { entryOf } from "../lookup.js";

/**
 * The type classes of the screen (B8-SCR-096 to B8-SCR-113): the face, the em size and the cap or
 * digit height of the specification. The CSS classes of `fonts.module.css` set the family and
 * the size of the same names; the cap height places the baseline of a text whose capitals start at
 * a row (02: "digits y 17..37").
 */

/** The two bundled faces (B8-SCR-114): Condensed Bold for values and texts, Condensed Medium for messages and lists. */
export type FontFace = "text" | "message";

/** The figures of a class: tabular for the values, proportional for every other class (B8-SCR-114). */
export type FigureStyle = "tabular" | "proportional";

/** The ID of a type class (B8-SCR-096 to B8-SCR-113). */
export type TypeClass =
  | "valueXL"
  | "valueL"
  | "valueM"
  | "valueS"
  | "valueXS"
  | "valueSecondary"
  | "time"
  | "menuTitle"
  | "waveLabel"
  | "winLabel"
  | "infoText"
  | "key"
  | "tab"
  | "field"
  | "button"
  | "waveSub"
  | "message"
  | "list";

/** One type class. */
export interface TypeSpec {
  /** Condensed Bold for values and texts, Condensed Medium for messages and lists (B8-SCR-114). */
  readonly face: FontFace;
  /** em size in px, the cap height / 0.714. */
  readonly emPx: number;
  /** Cap height (digit height for values) in px. */
  readonly capPx: number;
  /** Tabular figures for the value classes, proportional for the others (B8-SCR-114). */
  readonly figures: FigureStyle;
  /** The letter spacing in px, added after every character but the last (B8-SCR-096 to B8-SCR-113). */
  readonly trackingPx: number;
}

/** The type classes by ID. */
export const TYPE_CLASSES: Readonly<Record<TypeClass, TypeSpec>> = {
  /** B8-SCR-096: the single main value of a 2-unit window. */
  valueXL: { face: "text", emPx: 140, capPx: 100, figures: "tabular", trackingPx: -7.0 },
  /** B8-SCR-097 */
  valueL: { face: "text", emPx: 92, capPx: 66, figures: "tabular", trackingPx: -4.6 },
  /** B8-SCR-098 */
  valueM: { face: "text", emPx: 73, capPx: 52, figures: "tabular", trackingPx: -3.7 },
  /** B8-SCR-099: the main value of a lower window. */
  valueS: { face: "text", emPx: 55, capPx: 39, figures: "tabular", trackingPx: -2.8 },
  /** B8-SCR-100 */
  valueXS: { face: "text", emPx: 39, capPx: 28, figures: "tabular", trackingPx: -2.0 },
  /** B8-SCR-101: secondary numeric fields (PR, Fi, RR). */
  valueSecondary: { face: "text", emPx: 31, capPx: 22, figures: "tabular", trackingPx: -1.6 },
  /** B8-SCR-102 */
  time: { face: "text", emPx: 28, capPx: 20, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-103 */
  menuTitle: { face: "text", emPx: 20, capPx: 14, figures: "proportional", trackingPx: -0.75 },
  /** B8-SCR-104 */
  waveLabel: { face: "text", emPx: 18, capPx: 13, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-105 */
  winLabel: { face: "text", emPx: 17, capPx: 12, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-106 */
  infoText: { face: "text", emPx: 17, capPx: 12, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-107 */
  key: { face: "text", emPx: 17, capPx: 12, figures: "proportional", trackingPx: -1.0 },
  /** B8-SCR-108 */
  tab: { face: "text", emPx: 17, capPx: 12, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-109 */
  field: { face: "text", emPx: 17, capPx: 12, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-110 */
  button: { face: "text", emPx: 17, capPx: 12, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-111 */
  waveSub: { face: "text", emPx: 14, capPx: 10, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-112 */
  message: { face: "message", emPx: 18, capPx: 13, figures: "proportional", trackingPx: 0 },
  /** B8-SCR-113 */
  list: { face: "message", emPx: 15, capPx: 11, figures: "proportional", trackingPx: 0 },
};

/**
 * The baseline of a text whose capitals or digits start at a row: the specification gives the first
 * row of the capitals, the baseline is the edge below the last one.
 *
 * @param capTop - The first row of the capitals or digits.
 * @param typeClass - The type class, which gives the height.
 * @returns The `y` of the baseline.
 */
export function baselineOf(capTop: number, typeClass: TypeClass): number {
  return capTop + entryOf(TYPE_CLASSES, typeClass).capPx;
}
