import type { AckFailure, EventLogEntry, EventLogEntryType, SessionId } from "@openresus/protocol";

import { rejection } from "./ack.js";

import type { EventLogRepository } from "../storage/event-log-repository.js";

/** The kind of correction that names an earlier entry. */
export type CorrectionType = "amendEvent" | "retractEvent" | "annotateEvent";

/** The entry types each correction may concern; `annotateEvent` may concern any entry. */
const AMENDABLE_TYPES: ReadonlySet<EventLogEntryType> = new Set<EventLogEntryType>(["recordEvent"]);
const RETRACTABLE_TYPES: ReadonlySet<EventLogEntryType> = new Set<EventLogEntryType>([
  "recordEvent",
  "markCriterion",
]);

/** Amendments and comments one entry may get; they bound the work of folding the run record. */
export const MAX_CORRECTIONS_PER_ENTRY = 50;

/**
 * Checks the entry a correction names. The messages are fixed text.
 *
 * - The entry does not exist in the session: `notFound`.
 * - `amendEvent` of an entry that is not a `recordEvent`, `retractEvent` of one that is neither a
 *   `recordEvent` nor a `markCriterion`: `invalidPayload`. Automatic entries (device actions,
 *   other instructor commands, server entries) are therefore never amended or retracted.
 * - `amendEvent` or `retractEvent` of an entry that has been retracted already: `conflict`.
 * - `annotateEvent`: any entry may be commented, also a retracted one.
 * - `amendEvent` or `annotateEvent` of an entry that has {@link MAX_CORRECTIONS_PER_ENTRY}
 *   amendments and comments already: `conflict`.
 *
 * @param eventLog - The event log of the session.
 * @param sessionId - The session.
 * @param type - The correction.
 * @param targetSeq - The `seq` the correction names.
 * @returns The failure to send, or `undefined` when the correction may be logged.
 */
export function refuseCorrectionTarget(
  eventLog: EventLogRepository,
  sessionId: SessionId,
  type: CorrectionType,
  targetSeq: number,
): AckFailure | undefined {
  const target: EventLogEntry | undefined = eventLog.findBySeq(sessionId, targetSeq);
  if (target === undefined) {
    return rejection("notFound", "Unknown entry");
  }
  if (
    type !== "retractEvent" &&
    eventLog.countCorrections(sessionId, targetSeq) >= MAX_CORRECTIONS_PER_ENTRY
  ) {
    return rejection("conflict", "The entry has too many corrections");
  }
  if (type === "annotateEvent") {
    return undefined;
  }
  const allowed = type === "amendEvent" ? AMENDABLE_TYPES : RETRACTABLE_TYPES;
  if (!allowed.has(target.type)) {
    return rejection("invalidPayload", "This entry cannot be corrected");
  }
  return eventLog.isRetracted(sessionId, targetSeq)
    ? rejection("conflict", "The entry has been taken back")
    : undefined;
}
