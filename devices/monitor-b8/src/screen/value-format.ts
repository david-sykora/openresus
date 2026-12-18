/**
 * The formatter of numbers on the screen (B8-SCR-095, B8-SCR-115 to B8-SCR-118): a pure function of
 * the value, its resolution and its display range.
 */

/** The text of a value that is not valid: three dashes (B8-SCR-095). */
export const NO_VALUE_TEXT = "---";

/** How a parameter shows its values: the decimals and the display range (B8-SCR-117). */
export interface ValueFormat {
  /** The resolution: 0 for whole numbers, 1 for the temperature, which always shows its decimal (B8-SCR-115). */
  readonly decimals: 0 | 1;
  /** The lowest value shown; a lower one reads `---` (B8-SCR-117). */
  readonly min: number;
  /** The highest value shown; a higher one reads `---` (B8-SCR-117). */
  readonly max: number;
}

/**
 * Rounds half up to a number of decimals without the error of binary fractions: 36.05 gives 36.1
 * although 36.05 x 10 is 360.49999999999994 (B8-SCR-115).
 */
function roundHalfUp(value: number, decimals: number): number {
  const text = String(value);
  const scaled = text.includes("e")
    ? value * 10 ** decimals
    : Number(`${text}e${String(decimals)}`);
  return Math.round(scaled) / 10 ** decimals;
}

/**
 * The text of a number: rounded half up to the resolution, a point as the decimal separator in
 * every language (B8-SCR-116), no leading zeros, no plus sign, no minus sign on a zero (B8-SCR-115).
 *
 * @param value - The number.
 * @param decimals - 0 or 1 decimals; the decimal is always written.
 * @returns For example `60`, `37.0`, `36.1`.
 */
export function numberText(value: number, decimals: 0 | 1): string {
  const rounded = roundHalfUp(value, decimals);
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(decimals);
}

/**
 * The text of a measured value in the value position of a window: `---` for no value and for a
 * value outside the display range (B8-SCR-095, B8-SCR-117), the rounded number otherwise.
 *
 * @param value - The value, or `undefined` while there is none.
 * @param format - The resolution and the display range of the parameter.
 * @returns The text.
 */
export function valueText(value: number | undefined, format: ValueFormat): string {
  if (value === undefined || !Number.isFinite(value) || value < format.min || value > format.max) {
    return NO_VALUE_TEXT;
  }
  return numberText(value, format.decimals);
}

/** A limit with a number, as the header shows it (B8-SCR-118). */
export interface LimitNumber {
  readonly kind: "value";
  readonly text: string;
}

/** A limit that is set off, which the header shows as the word `OFF` (B8-SCR-039). */
export interface LimitOff {
  readonly kind: "off";
}

/** A limit as the header shows it. */
export type LimitDisplay = LimitNumber | LimitOff;

/**
 * A limit of the settings as the header shows it: the number with the resolution of its value; a
 * limit that is set off shows `OFF` (B8-SCR-039, B8-SCR-118).
 *
 * @param limit - The limit of the settings, a number or `off`.
 * @param decimals - The resolution of the value of the parameter.
 * @returns What the header shows.
 */
export function limitDisplay(limit: number | "off", decimals: 0 | 1): LimitDisplay {
  return limit === "off" ? { kind: "off" } : { kind: "value", text: numberText(limit, decimals) };
}
