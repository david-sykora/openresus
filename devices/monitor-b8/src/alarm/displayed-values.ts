import { entryOf } from "../lookup.js";

import type { AlarmFacts } from "./alarm-facts.js";
import type { LimitField } from "./alarm-settings.js";

/**
 * The values of the parameters as the windows display them (B8-ALM-003): what the bars and scales
 * of the alarm menus mark and what `Auto Limits` works from. A value that is not displayed (dashes)
 * is `undefined`.
 */
export interface DisplayedValues {
  readonly hr: number | undefined;
  readonly pr: number | undefined;
  readonly spo2: number | undefined;
  readonly nibpSys: number | undefined;
  readonly nibpDia: number | undefined;
  readonly nibpMean: number | undefined;
  readonly etco2: number | undefined;
  readonly rr: number | undefined;
  readonly t1: number | undefined;
}

/** A device that displays nothing: every value shows dashes. */
export const NO_DISPLAYED_VALUES: DisplayedValues = {
  hr: undefined,
  pr: undefined,
  spo2: undefined,
  nibpSys: undefined,
  nibpDia: undefined,
  nibpMean: undefined,
  etco2: undefined,
  rr: undefined,
  t1: undefined,
};

/**
 * The displayed values of the facts of a moment.
 *
 * @param facts - The facts of the alarm system.
 * @returns The displayed values.
 */
export function displayedValuesOf(facts: AlarmFacts): DisplayedValues {
  return {
    hr: facts.hr,
    pr: facts.pr,
    spo2: facts.spo2,
    nibpSys: facts.nibp?.systolic,
    nibpDia: facts.nibp?.diastolic,
    nibpMean: facts.nibp?.mean,
    etco2: facts.etco2,
    rr: facts.rr,
    t1: facts.t1,
  };
}

/** Which displayed value each alarm reads: the critical alarms read the value of their basic alarm. */
const READERS: Readonly<Record<LimitField, (values: DisplayedValues) => number | undefined>> = {
  hr: (values) => values.hr,
  hrCritical: (values) => values.hr,
  spo2: (values) => values.spo2,
  spo2Critical: (values) => values.spo2,
  prSpo2: (values) => values.pr,
  nibpSys: (values) => values.nibpSys,
  nibpMean: (values) => values.nibpMean,
  nibpDia: (values) => values.nibpDia,
  etco2: (values) => values.etco2,
  rrCo2: (values) => values.rr,
  t1: (values) => values.t1,
};

/**
 * The displayed value an alarm is formed from and its bar and scale mark (B8-ALM-163, B8-ALM-182):
 * the critical alarms use the value of their basic alarm.
 *
 * @param values - The displayed values.
 * @param field - The parameter alarm.
 * @returns The value, `undefined` for dashes.
 */
export function displayedValueOf(values: DisplayedValues, field: LimitField): number | undefined {
  return entryOf(READERS, field)(values);
}

/**
 * Whether two sets of displayed values are the same, so a screen redraws the alarm pages only when
 * a value changed.
 *
 * @param left - One set.
 * @param right - The other set.
 * @returns `true` when every value is equal.
 */
export function sameDisplayedValues(left: DisplayedValues, right: DisplayedValues): boolean {
  return (
    left.hr === right.hr &&
    left.pr === right.pr &&
    left.spo2 === right.spo2 &&
    left.nibpSys === right.nibpSys &&
    left.nibpDia === right.nibpDia &&
    left.nibpMean === right.nibpMean &&
    left.etco2 === right.etco2 &&
    left.rr === right.rr &&
    left.t1 === right.t1
  );
}
