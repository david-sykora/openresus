import {
  AUTO_INITIAL_PRESSURE_MMHG,
  END_FLOOR_MMHG,
  END_MARGIN_MMHG,
  END_WITHOUT_DIASTOLIC_MMHG,
  MS_PER_BEAT_MINUTE,
  SEARCH_MARGIN_MMHG,
  SEARCH_MAX_MMHG,
  SEARCH_OFFSET_MMHG,
  STEP_BEATS,
  STEP_DEFAULT_MS,
  STEP_MAX_MS,
  STEP_MIN_MS,
  TARGET_MAX_MMHG,
  TARGET_MIN_MMHG,
  TARGET_OFFSET_MMHG,
  TARGET_ROUNDING_MMHG,
} from "./nibp-constants.js";

import type { NibpSettings } from "./nibp-constants.js";

/** Pure pressures and times of a measurement (B8-NBP-022 to B8-NBP-027). */

/** A pressure rounded to the nearest 5 mmHg (B8-NBP-022, B8-NBP-024). */
function roundedToFive(mmHg: number): number {
  return Math.round(mmHg / TARGET_ROUNDING_MMHG) * TARGET_ROUNDING_MMHG;
}

/**
 * The initial pressure of the settings: 135 mmHg for the adult cuff while `Auto Initial Inflate` is
 * on, the value of `Init. Pressure` otherwise (B8-NBP-022, B8-NBP-075).
 *
 * @param settings - The NIBP settings in force.
 * @returns The pressure in mmHg.
 */
export function initialPressure(settings: NibpSettings): number {
  return settings.autoInitialInflate ? AUTO_INITIAL_PRESSURE_MMHG : settings.initPressureMmHg;
}

/**
 * The pressure a measurement inflates to: the initial pressure while there is no previous result
 * (the first measurement after switch-on and after a change of `Init. Pressure`, `Auto Initial
 * Inflate` or `Cuff Size`), otherwise the previous systolic + 30, rounded to 5, within 100 to 250
 * (B8-NBP-022).
 *
 * @param settings - The NIBP settings in force.
 * @param previousSystolic - The systolic of the previous result; `undefined` for none.
 * @returns The target in mmHg.
 */
export function targetPressure(
  settings: NibpSettings,
  previousSystolic: number | undefined,
): number {
  if (previousSystolic === undefined) {
    return initialPressure(settings);
  }
  return Math.min(
    Math.max(roundedToFive(previousSystolic + TARGET_OFFSET_MMHG), TARGET_MIN_MMHG),
    TARGET_MAX_MMHG,
  );
}

/**
 * The systolic search: when the server systolic is above the target minus 5 mmHg at the end of the
 * inflation, the cuff re-inflates once to the systolic + 30 (B8-NBP-024).
 *
 * @param systolic - The server systolic; `undefined` for none.
 * @param targetMmHg - The target pressure.
 * @returns The pressure to re-inflate to, or `undefined` for no search.
 */
export function searchTarget(systolic: number | undefined, targetMmHg: number): number | undefined {
  if (systolic === undefined || systolic <= targetMmHg - SEARCH_MARGIN_MMHG) {
    return undefined;
  }
  return Math.min(roundedToFive(systolic + SEARCH_OFFSET_MMHG), SEARCH_MAX_MMHG);
}

/**
 * The pressure at or below which the step deflation ends: the server diastolic minus 10, 40 mmHg
 * while the diastolic is null; never below 0 (B8-NBP-025, OQ-1448).
 *
 * @param diastolic - The server diastolic; `undefined` for none.
 * @returns The end pressure in mmHg.
 */
export function endPressure(diastolic: number | undefined): number {
  return diastolic === undefined
    ? END_WITHOUT_DIASTOLIC_MMHG
    : Math.max(diastolic - END_MARGIN_MMHG, END_FLOOR_MMHG);
}

/**
 * How long a step is held: two heartbeats at the server heart rate (`2 x 60 / hr` s), at least
 * 1.0 s and at most 3.0 s, 2.0 s while the heart rate is null or 0 (B8-NBP-023).
 *
 * @param hr - The server heart rate in beats per minute; `undefined` for none.
 * @returns The hold in whole milliseconds.
 */
export function stepHoldMs(hr: number | undefined): number {
  if (hr === undefined || hr <= 0) {
    return STEP_DEFAULT_MS;
  }
  const beats = Math.round((STEP_BEATS * MS_PER_BEAT_MINUTE) / hr);
  return Math.min(Math.max(beats, STEP_MIN_MS), STEP_MAX_MS);
}

/**
 * The mean of a result: the server mean, or `round((systolic + 2 x diastolic) / 3)` while it is
 * null (B8-NBP-027).
 *
 * @param systolic - The server systolic.
 * @param diastolic - The server diastolic.
 * @param mean - The server mean; `undefined` for none.
 * @returns The mean in whole mmHg.
 */
export function meanOf(systolic: number, diastolic: number, mean: number | undefined): number {
  return Math.round(mean ?? (systolic + 2 * diastolic) / 3);
}
