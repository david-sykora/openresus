import { EARLY_FIELD_ROWS } from "./setup-field-rows-early.js";
import { LATE_FIELD_ROWS } from "./setup-field-rows-late.js";

import type { SetupFieldRow } from "./setup-field-row.js";

/**
 * Leaves of the MonitorL15 setup profile, in the order of the factory-defaults
 * table. Labels live in the device catalogue under `device.monitorL15.setup`.
 */
export const FIELD_ROWS: readonly SetupFieldRow[] = [...EARLY_FIELD_ROWS, ...LATE_FIELD_ROWS];
