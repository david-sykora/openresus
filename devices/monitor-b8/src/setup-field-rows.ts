import { LIMIT_FIELD_ROWS } from "./setup-field-rows-limits.js";
import { MEASUREMENT_FIELD_ROWS } from "./setup-field-rows-measurement.js";
import { OTHER_FIELD_ROWS } from "./setup-field-rows-other.js";

import type { SetupFieldRow } from "./setup-field-row.js";

/**
 * Every leaf of the setup profile with its requirement and label, in the group order of B8-SET-005
 * and the row order of the configuration tables. The alarm limits come before the other alarm
 * settings, as in the table of 05-alarms.
 */
export const FIELD_ROWS: readonly SetupFieldRow[] = [
  ...MEASUREMENT_FIELD_ROWS,
  ...LIMIT_FIELD_ROWS,
  ...OTHER_FIELD_ROWS,
];
