import { SAVED_REPORTS_MAX_ROWS } from "./twelve-lead-constants.js";

import type { RecordSummary } from "./twelve-lead-state.js";

/**
 * The rows of `Saved Reports` (B8-L12-023, B8-L12-031, OQ-1310): the records of this device
 * instance, newest first, at most 15; the older ones stay on the device page and are not listed.
 *
 * @param records - Every record, oldest first.
 * @returns The rows, newest first.
 */
export function savedRowsOf(records: readonly RecordSummary[]): readonly RecordSummary[] {
  return records.toReversed().slice(0, SAVED_REPORTS_MAX_ROWS);
}
