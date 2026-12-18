import { drawnEmOf } from "./typography.js";

import type { TypeClass } from "./typography.js";

/**
 * The advances in em of the glyphs of the face `value` (the bundled ExtraCondensed Bold), measured
 * from the font file: the digits are tabular, the others are what the parts of the NIBP block need. The
 * drawn width is the advance times the em times the face scale of D3-SCR-121 (`drawnEmOf`): the digit
 * advance on the screen is 0.461 x 0.78 = 0.36 em.
 */
export const VALUE_DIGIT_EM = 0.461;
export const VALUE_SLASH_EM = 0.404;
export const VALUE_SPACE_EM = 0.18;
export const VALUE_PAREN_EM = 0.315;
export const VALUE_COLON_EM = 0.26;

/** The advances in em of the digits and the colon of the face `text` (Condensed Bold, scale 1.0), which the time `HH:MM` uses (D3-SCR-103). */
export const TEXT_DIGIT_EM = 0.494;
export const TEXT_COLON_EM = 0.266;

/**
 * The width in px of `count` digits of a class of the face `value`.
 *
 * @param count - The number of digits.
 * @param typeClass - The class.
 * @returns The advance width.
 */
export function digitsWidthOf(count: number, typeClass: TypeClass): number {
  return count * VALUE_DIGIT_EM * drawnEmOf(typeClass);
}

/**
 * The width in px of the time `HH:MM` in `topLabel`: four digits and the colon.
 *
 * @returns The advance width.
 */
export function timeWidthOf(): number {
  return (4 * TEXT_DIGIT_EM + TEXT_COLON_EM) * drawnEmOf("topLabel");
}

/**
 * The width in px of `<sys> /<dia>` in `valueM`: the digits, a space and the slash.
 *
 * @param systolic - The systolic as text.
 * @param diastolic - The diastolic as text.
 * @returns The advance width.
 */
export function sysDiaWidthOf(systolic: string, diastolic: string): number {
  const em = drawnEmOf("valueM");
  return (
    (systolic.length + diastolic.length) * VALUE_DIGIT_EM * em +
    (VALUE_SPACE_EM + VALUE_SLASH_EM) * em
  );
}
