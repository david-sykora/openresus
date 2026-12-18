import { STAT_BAR_MIN } from "./nibp-constants.js";

import type { CycleTimeMin } from "./nibp-constants.js";
import type { NibpShown } from "./nibp-view.js";

/**
 * The texts of the NIBP that are numbers with a unit: the cycle time of the list and of the bar
 * (B8-NBP-007, B8-NBP-040), the values of the window (B8-NBP-002, B8-NBP-003) and the time of a
 * result (B8-NBP-005). Units stay as written in every language.
 */

/** Minutes in an hour: a cycle time of a whole number of hours reads `1 h`, `2 h`, `4 h`. */
const MIN_PER_HOUR = 60;

/**
 * The text of a cycle time: `15 min`, `2.5 min`, `1 h` (B8-NBP-040).
 *
 * @param cycleMin - The cycle time in minutes.
 * @returns The text.
 */
export function cycleText(cycleMin: CycleTimeMin): string {
  return cycleMin >= MIN_PER_HOUR
    ? `${String(cycleMin / MIN_PER_HOUR)} h`
    : `${String(cycleMin)} min`;
}

/** The text of the STAT bar: the 5 min of the period (B8-NBP-008). */
export const STAT_BAR_TEXT = `${String(STAT_BAR_MIN)} min`;

/**
 * The text of the time of a result: the hour without a leading zero and two digits of minutes
 * (B8-NBP-005).
 *
 * @param hours - The hour, as the time of day gives it.
 * @param minutes - The minutes, two digits.
 * @returns `H:MM`.
 */
export function resultTime(hours: string, minutes: string): string {
  return `${hours}:${minutes}`;
}

/** The dashes of a value that is not valid (B8-NBP-004). */
export const NIBP_DASHES = "---";

/** The two lines of the values in the order of a display format: texts and the small labels above them. */
export interface NibpLinesText {
  /** The larger line. */
  readonly primary: string;
  /** The smaller line. */
  readonly secondary: string;
}

/**
 * The texts of the two value lines (B8-NBP-002, B8-NBP-003, B8-NBP-004): `Sys/Dia (Mean)` has the
 * larger `<sys>/ <dia>` over `(<mean>)`, `(Mean) Sys/Dia` the larger `(<mean>)` over `<sys> / <dia>`;
 * before a result and after a failure every part reads `---`.
 *
 * @param shown - The values, or `undefined` for dashes.
 * @param sysDiaFirst - The display format is `Sys/Dia (Mean)`.
 * @returns The two lines.
 */
export function nibpLinesText(shown: NibpShown | undefined, sysDiaFirst: boolean): NibpLinesText {
  const mean = `(${shown === undefined ? NIBP_DASHES : String(shown.mean)})`;
  if (shown === undefined) {
    const dashes = `${NIBP_DASHES}/${NIBP_DASHES}`;
    return sysDiaFirst
      ? { primary: dashes, secondary: mean }
      : { primary: mean, secondary: dashes };
  }
  const pair = sysDiaFirst
    ? `${String(shown.systolic)}/ ${String(shown.diastolic)}`
    : `${String(shown.systolic)} / ${String(shown.diastolic)}`;
  return sysDiaFirst ? { primary: pair, secondary: mean } : { primary: mean, secondary: pair };
}
