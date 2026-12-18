import type { NoValueBar } from "./no-value-bars.js";
import type { TextAnchor } from "./ScreenText.js";
import type { TypeClass } from "./typography.js";

/** The colour of a part: the NIBP colour, or its dim variant for the previous values while a measurement runs (D3-NBP-003). */
export type NibpTone = "main" | "dim";

/** One text of the block. */
export interface NibpPartText {
  readonly id: string;
  readonly text: string;
  readonly x: number;
  /** The baseline. */
  readonly y: number;
  readonly typeClass: TypeClass;
  readonly anchor: TextAnchor;
  readonly tone: NibpTone;
  /** The width in px the text is fitted to (the prompt ends at x 733, D3-SCR-125); absent for a text that keeps its own width. */
  readonly fitWidth?: number;
}

/** A no-value bar and the position it stands in (D3-NBP-002, D3-NBP-029, D3-NBP-041). */
export interface NibpBar extends NoValueBar {
  readonly position: "systolic" | "diastolic" | "mean";
  readonly tone: NibpTone;
}

/** The parts of `nibpBlock` to draw. */
export interface NibpPartsView {
  readonly texts: readonly NibpPartText[];
  readonly bars: readonly NibpBar[];
}

/** The parts of the result that the not drawn phase of a flashing numeric hides (D3-ALM-105, D3-ALM-106). */
export interface NibpHide {
  readonly sys: boolean;
  readonly mean: boolean;
  readonly dia: boolean;
}

/** Nothing hidden. */
export const NO_NIBP_HIDE: NibpHide = { sys: false, mean: false, dia: false };

/** The texts the parts need from the catalogue, in the screen language. */
export interface NibpLabels {
  /** The mode text of the block as the view names it (`Manual`, `Auto`, `STAT`). */
  readonly mode: string;
  readonly cuff: string;
  readonly prompt: string;
}

/** The nothing-to-draw result of a part. */
export const NO_NIBP_PARTS: NibpPartsView = { texts: [], bars: [] };

/**
 * The text of one part.
 *
 * @param id - The test id of the part.
 * @param content - The text.
 * @param x - The anchor.
 * @param y - The baseline.
 * @param typeClass - The type class.
 * @param anchor - Where the text stands at `x`.
 * @param tone - The colour.
 * @returns The part.
 */
export function nibpText(
  id: string,
  content: string,
  x: number,
  y: number,
  typeClass: TypeClass,
  anchor: TextAnchor = "start",
  tone: NibpTone = "main",
): NibpPartText {
  return { id, text: content, x, y, typeClass, anchor, tone };
}
