import { EARLY_FIELD_ROWS } from "./setup-field-rows-early.js";
import { LATE_FIELD_ROWS } from "./setup-field-rows-late.js";

import type { SetupFieldRow } from "./setup-field-row.js";

/** Every leaf of the setup profile with its requirement and texts, in the order of the factory-defaults tables. */
export const FIELD_ROWS: readonly SetupFieldRow[] = [...EARLY_FIELD_ROWS, ...LATE_FIELD_ROWS];
