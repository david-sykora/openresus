import type { EventLogEntry, EventLogEntryType } from "@openresus/protocol";

import type { TimelineRecord, TimelineSource } from "./timeline-types.js";

/**
 * Entry types that correct, comment on or summarise other entries. They are folded into the
 * items they concern, or into the category notes, and are not items themselves.
 */
export const CORRECTION_ENTRY_TYPES: ReadonlySet<EventLogEntryType> = new Set<EventLogEntryType>([
  "amendEvent",
  "retractEvent",
  "annotateEvent",
  "setCategoryNote",
]);

/**
 * The time the entry says its event happened at: `occurredAtMs` of a `recordEvent`, `atMs` of a
 * `markCriterion`, else the session time it was written at.
 *
 * @param entry - An entry of the event log.
 * @returns The effective session time, in milliseconds.
 */
export function entryTimeMs(entry: EventLogEntry): number {
  if (entry.type === "recordEvent") {
    return entry.payload.occurredAtMs ?? entry.sessionTimeMs;
  }
  if (entry.type === "markCriterion") {
    return entry.payload.atMs ?? entry.sessionTimeMs;
  }
  return entry.sessionTimeMs;
}

/**
 * The values of a `recordEvent`.
 *
 * @param entry - An entry of the event log.
 * @returns The values, or `null` when the entry is not a `recordEvent`.
 */
export function recordOf(entry: EventLogEntry): TimelineRecord | null {
  if (entry.type !== "recordEvent") {
    return null;
  }
  return {
    catalogueItemId: entry.payload.catalogueItemId ?? null,
    doseText: entry.payload.doseText ?? null,
    route: entry.payload.route ?? null,
    text: entry.payload.text ?? null,
  };
}

/**
 * The source tag of an entry: a `device` with its instance, the `server`, an `entry` for what the
 * instructor wrote with `recordEvent`, else `instructor`.
 *
 * @param entry - An entry of the event log.
 * @returns The source tag.
 */
export function sourceOf(entry: EventLogEntry): TimelineSource {
  if (entry.source === "device") {
    return { kind: "device", deviceInstanceId: entry.deviceInstanceId ?? null };
  }
  if (entry.source === "server") {
    return { kind: "server" };
  }
  return entry.type === "recordEvent" ? { kind: "entry" } : { kind: "instructor" };
}
