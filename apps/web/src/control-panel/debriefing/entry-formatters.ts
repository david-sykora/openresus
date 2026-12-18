import type { TimelineItem } from "@openresus/timeline";

import { COMMAND_FORMATTERS } from "./command-formatters.js";
import { DEVICE_FORMATTERS } from "./device-formatters.js";
import { ECG_PATHOLOGY_FORMATTERS } from "./ecg-pathology-formatters.js";
import { PACING_RESPONSE_FORMATTERS } from "./pacing-response-formatters.js";
import { RUN_FORMATTERS } from "./run-formatters.js";
import { SCENARIO_FORMATTERS } from "./scenario-formatters.js";
import { SETUP_FORMATTERS } from "./setup-formatters.js";
import { SHOCK_OUTCOME_FORMATTERS } from "./shock-outcome-formatters.js";

import type { EntryFormatter, FormatContext, RowEntryType } from "./formatter-support.js";

/**
 * One formatter for each entry type that is a row: a missing type is a compile error here and a
 * failing test in `entry-formatters.test.ts` (DB-04).
 */
export const ENTRY_FORMATTERS: Readonly<Record<RowEntryType, EntryFormatter>> = {
  ...DEVICE_FORMATTERS,
  ...COMMAND_FORMATTERS,
  ...PACING_RESPONSE_FORMATTERS,
  ...ECG_PATHOLOGY_FORMATTERS,
  ...SHOCK_OUTCOME_FORMATTERS,
  ...SETUP_FORMATTERS,
  ...RUN_FORMATTERS,
  ...SCENARIO_FORMATTERS,
};

const FORMATTER_BY_TYPE: ReadonlyMap<string, EntryFormatter> = new Map(
  Object.entries(ENTRY_FORMATTERS),
);

/**
 * The one-line, translated text of a timeline item (DB-04).
 *
 * @param context - Translator, run start and devices.
 * @param item - An item of the timeline.
 * @returns The text; an item of a type that is not a row has none.
 */
export function formatEntry(context: FormatContext, item: TimelineItem): string {
  return FORMATTER_BY_TYPE.get(item.entry.type)?.(context, item) ?? "";
}
