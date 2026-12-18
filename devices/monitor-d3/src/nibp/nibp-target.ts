import {
  END_MARGIN_MMHG,
  END_WITHOUT_DIASTOLIC_MMHG,
  MS_PER_MINUTE,
  SEARCH_MARGIN_MMHG,
  SEARCH_OFFSET_MMHG,
  SEARCH_ROUNDING_MMHG,
  STEP_BEATS,
  STEP_DEFAULT_MS,
  STEP_MAX_MS,
  STEP_MIN_MS,
  pressureRangeOf,
} from "./nibp-constants.js";

import type { NibpCategory } from "./nibp-constants.js";

/** Pure pressures and times of a measurement (D3-NBP-022 to D3-NBP-026). */

/**
 * The systolic search (D3-NBP-022): when the server systolic is at or above the initial pressure
 * minus 10 mmHg at the end of the inflation, the cuff re-inflates once to the systolic + 30 rounded
 * up to 10, at most 280 mmHg (`Adu`) or 210 mmHg (`Ped`).
 *
 * @param systolic - The server systolic; `undefined` for none.
 * @param initialMmHg - The pressure the inflation went to.
 * @param category - The patient category in force.
 * @returns The pressure to re-inflate to, or `undefined` for no search.
 */
export function searchTarget(
  systolic: number | undefined,
  initialMmHg: number,
  category: NibpCategory,
): number | undefined {
  if (systolic === undefined || systolic < initialMmHg - SEARCH_MARGIN_MMHG) {
    return undefined;
  }
  const rounded = Math.ceil((systolic + SEARCH_OFFSET_MMHG) / SEARCH_ROUNDING_MMHG);
  return Math.min(rounded * SEARCH_ROUNDING_MMHG, pressureRangeOf(category).max);
}

/**
 * The pressure at or below which the step deflation ends (D3-NBP-024): the server diastolic minus
 * 10, 40 mmHg while the diastolic is null; never below 0.
 *
 * @param diastolic - The server diastolic; `undefined` for none.
 * @returns The end pressure in mmHg.
 */
export function endPressure(diastolic: number | undefined): number {
  return diastolic === undefined
    ? END_WITHOUT_DIASTOLIC_MMHG
    : Math.max(diastolic - END_MARGIN_MMHG, 0);
}

/**
 * How long a step is held (D3-NBP-023): two heartbeats at the server heart rate (`2 x 60 / hr` s),
 * at least 1.0 s and at most 3.0 s, 2.0 s while the heart rate is null or 0.
 *
 * @param hr - The server heart rate in beats per minute; `undefined` for none.
 * @returns The hold in whole milliseconds.
 */
export function stepHoldMs(hr: number | undefined): number {
  if (hr === undefined || hr <= 0) {
    return STEP_DEFAULT_MS;
  }
  const beats = Math.round((STEP_BEATS * MS_PER_MINUTE) / hr);
  return Math.min(Math.max(beats, STEP_MIN_MS), STEP_MAX_MS);
}

/**
 * The mean of a result (D3-NBP-026): the server mean, or `round((systolic + 2 x diastolic) / 3)`
 * while it is null.
 *
 * @param systolic - The server systolic.
 * @param diastolic - The server diastolic.
 * @param mean - The server mean; `undefined` for none.
 * @returns The mean in whole mmHg.
 */
export function meanOf(systolic: number, diastolic: number, mean: number | undefined): number {
  return Math.round(mean ?? (systolic + 2 * diastolic) / 3);
}
