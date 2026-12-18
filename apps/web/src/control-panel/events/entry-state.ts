import type { EventLogEntry } from "@openresus/protocol";
import { foldTimeline } from "@openresus/timeline";
import type { PauseInterval, TimelineItem } from "@openresus/timeline";

import { shownRunTime } from "../shell/format-run-time.js";

import type { ShownRunTime } from "../shell/format-run-time.js";

/** The entry types the sheet reads: what the instructor wrote with `recordEvent`. */
const RECORD_TYPES: ReadonlySet<EventLogEntry["type"]> = new Set(["recordEvent"]);

/**
 * The manual entries of the event log folded into the timeline: the amendments and retractions
 * are applied, so the sheet shows what the record says now.
 *
 * @param entries - The event log of the session.
 * @returns The `recordEvent` items in timeline order.
 */
export function recordItems(entries: readonly EventLogEntry[]): readonly TimelineItem[] {
  return foldTimeline(entries, { entryTypes: RECORD_TYPES });
}

/**
 * The last entry of a catalogue item that was not retracted: the one with the latest effective
 * time.
 *
 * @param items - The `recordEvent` items.
 * @param catalogueItemId - The item of the catalogue.
 * @returns The latest entry, or `undefined` when there is none.
 */
export function lastEntryOf(
  items: readonly TimelineItem[],
  catalogueItemId: string,
): TimelineItem | undefined {
  const given = items.filter(
    (item) => !item.retracted && item.record?.catalogueItemId === catalogueItemId,
  );
  return given.at(-1);
}

/** The time of an entry as the panel shows it: a run time, or the preparation word. */
export function shownEntryTime(
  item: TimelineItem,
  startedAtMs: number | null,
  pauses: readonly PauseInterval[] = [],
): ShownRunTime {
  return shownRunTime(item.timeMs, startedAtMs, pauses);
}
