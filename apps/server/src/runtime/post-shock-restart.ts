import type { EventLogEntry, SessionId } from "@openresus/protocol";

import { MAX_EVENT_PAGE_SIZE } from "../storage/index.js";

import type { PendingShockOutcome } from "../realtime/session-runtime.js";
import type { EventLogRepository } from "../storage/index.js";

/**
 * The entry types that drop an outcome waiting for the end of the isoelectric pause: an
 * accepted `setRhythm`, `applyPreset` (also `vitalsOnly`) or `setVitals`, and an accepted
 * `defibrillate` of any device. Only accepted, non-duplicate commands are logged, so every such
 * entry counts.
 */
const CANCELLING_ENTRY_TYPES: ReadonlySet<string> = new Set([
  "setRhythm",
  "applyPreset",
  "setVitals",
  "hemodynamicsChanged",
  "defibrillate",
]);

/**
 * Reads the entries of a session's log after a `seq`, page by page, oldest first.
 *
 * @param log - The event log.
 * @param sessionId - The session.
 * @param afterSeq - Read entries after this sequence number (exclusive).
 * @returns The entries, lazily.
 */
export function* entriesAfter(
  log: Pick<EventLogRepository, "listBySession">,
  sessionId: SessionId,
  afterSeq: number,
): Generator<EventLogEntry> {
  let cursor = afterSeq;
  for (;;) {
    const page = log.listBySession(sessionId, { afterSeq: cursor, limit: MAX_EVENT_PAGE_SIZE });
    const last = page.at(-1);
    if (last === undefined) {
      return;
    }
    yield* page;
    cursor = last.seq;
  }
}

/**
 * Rebuilds the outcome that waited for the end of the isoelectric pause from what the event log
 * still knows. The newest `shockOutcomeApplied` counts when it carries a pause, its end
 * (shock time plus pause) lies after `loggedUntilMs` (the restored session time is never behind
 * it, so an earlier end is over) and no cancelling entry has a higher `seq` than it. The entry
 * is the one the shock's own `defibrillate` precedes, so that `defibrillate` never cancels it.
 * The runtime still compares the end with the session time it starts at.
 *
 * @param applied - The newest `shockOutcomeApplied` entry (see `latestEntryOfType`); any other entry or `undefined` means none.
 * @param loggedUntilMs - The largest session time of the log.
 * @param later - Reads the entries after a `seq`.
 * @returns The outcome and the session time at which it is applied; `undefined` when none waits.
 */
export function rebuildPendingShockOutcome(
  applied: EventLogEntry | undefined,
  loggedUntilMs: number,
  later: (afterSeq: number) => Iterable<EventLogEntry>,
): PendingShockOutcome | undefined {
  if (applied?.type !== "shockOutcomeApplied") {
    return undefined;
  }
  const pauseMs = applied.payload.isoelectricPauseMs ?? 0;
  const dueAtMs = applied.sessionTimeMs + pauseMs;
  if (pauseMs === 0 || dueAtMs <= loggedUntilMs) {
    return undefined;
  }
  for (const entry of later(applied.seq)) {
    if (CANCELLING_ENTRY_TYPES.has(entry.type)) {
      return undefined;
    }
  }
  return { outcome: applied.payload.outcome, dueAtMs };
}
