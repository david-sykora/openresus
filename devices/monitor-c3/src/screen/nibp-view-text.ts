import { NO_TIME_TEXT, lastTimeText } from "../nibp/nibp-text.js";

import type { NibpResult } from "../nibp/nibp-model.js";

/** What the value area shows without a result (C3-NBP-018). */
export const NO_RESULT_TEXT = "--/--";
/** What the MAP shows without a result (C3-NBP-018). */
export const NO_MAP_TEXT = "(--)";

/**
 * The systolic and diastolic pressure of a result: `123 / 83` in the user interface, with spaces
 * around the slash, and `123/83` in the NIBP field, without (C3-NBP-010).
 *
 * @param result - The result, or `undefined` before the first one or after a failure.
 * @param spaced - Spaces around the slash.
 * @returns The text, or the dashes.
 */
export function pressureText(result: NibpResult | undefined, spaced: boolean): string {
  if (result === undefined) {
    return NO_RESULT_TEXT;
  }
  return `${String(result.systolic)}${spaced ? " / " : "/"}${String(result.diastolic)}`;
}

/**
 * The MAP of a result in parentheses (C3-NBP-010).
 *
 * @param result - The result, or `undefined`.
 * @returns The text, or `(--)`.
 */
export function meanText(result: NibpResult | undefined): string {
  return result === undefined ? NO_MAP_TEXT : `(${String(result.mean)})`;
}

/**
 * The filled quality stars of what is shown: two or three for a result, none otherwise (C3-NBP-019).
 *
 * @param result - The result, or `undefined`.
 * @returns How many of the three stars are filled.
 */
export function filledStarsOf(result: NibpResult | undefined): number {
  return result?.stars ?? 0;
}

/**
 * The time after `Last:` (C3-NBP-010): `H:MM` of the last result, or `--:--` before the first.
 *
 * @param wallEpochMs - The wall clock time of the last result, or `undefined`.
 * @returns The text.
 */
export function lastText(wallEpochMs: number | undefined): string {
  return wallEpochMs === undefined ? NO_TIME_TEXT : lastTimeText(wallEpochMs);
}
