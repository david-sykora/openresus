import { ALARM_SETTING_FIELD_ROWS } from "./setup-field-rows-alarm-settings.js";
import { LATE_LIMIT_FIELD_ROWS } from "./setup-field-rows-limits-late.js";
import { LIMIT_FIELD_ROWS } from "./setup-field-rows-limits.js";
import { MEASUREMENT_FIELD_ROWS } from "./setup-field-rows-measurement.js";
import { TAIL_FIELD_ROWS } from "./setup-field-rows-tail.js";
import { THERAPY_FIELD_ROWS } from "./setup-field-rows-therapy.js";

import type { SetupFieldRow } from "./setup-field-row.js";

/**
 * Every leaf of the setup profile with its requirement and label, in the group order of D3-SET-005
 * (general, display, ecg, spo2, nibp, co2, alarms, sounds, manual, aed, pacer, cpr, simulation) and
 * in the field order of the profile schema.
 */
export const FIELD_ROWS: readonly SetupFieldRow[] = [
  ...MEASUREMENT_FIELD_ROWS,
  ...LIMIT_FIELD_ROWS,
  ...LATE_LIMIT_FIELD_ROWS,
  ...ALARM_SETTING_FIELD_ROWS,
  ...THERAPY_FIELD_ROWS,
  ...TAIL_FIELD_ROWS,
];
