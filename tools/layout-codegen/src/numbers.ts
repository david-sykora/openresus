import { LayoutSvgError } from "./errors.js";

/** Characters an SVG number may consist of; the value itself is checked with `Number`. */
const NUMBER_CHARACTERS = /^[+-]?[\d.][\d.eE+-]*$/;
const SEPARATOR_PATTERN = /[\s,]+/;

/**
 * Parses an SVG number (plain decimal, optional sign and exponent, no unit, no hex).
 * Returns undefined when the text is not a finite number.
 */
export function parseNumber(text: string): number | undefined {
  if (!NUMBER_CHARACTERS.test(text)) {
    return undefined;
  }
  const value = Number(text);
  return Number.isFinite(value) ? value : undefined;
}

/**
 * Splits a whitespace/comma separated list of SVG numbers.
 *
 * @throws LayoutSvgError when a token is not a number; `context` names where it was found.
 */
export function parseNumberList(text: string, context: string): readonly number[] {
  const trimmed = text.trim();
  if (trimmed === "") {
    return [];
  }
  return trimmed.split(SEPARATOR_PATTERN).map((token) => {
    const value = parseNumber(token);
    if (value === undefined) {
      throw new LayoutSvgError(`invalid number "${token}" in ${context}`);
    }
    return value;
  });
}
