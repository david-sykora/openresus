import type { AckFailure, EventLogEntry, SessionId } from "@openresus/protocol";

import { rejection } from "./ack.js";
import { emitEventLogged } from "./broadcast.js";

import type { GatewayContext } from "./gateway-context.js";
import type { JoinedClient } from "./socket-types.js";

/**
 * Entries a session's log may hold before the server stops logging the messages of its devices
 * and the commands of its instructors (SE-11). A long training writes a few thousand; the limit
 * only stops a client that floods the log. Of the client messages only `endSession` is still
 * logged, so a full session can be ended. The entries the server writes itself (the phases,
 * transitions and patient commands of a running scenario, the shock outcome of an accepted device
 * action) are not counted against the cap: a scenario bounds them, not a client.
 */
export const MAX_LOG_ENTRIES = 50_000;

/** The answer to a message that would add an entry to a full log. */
export const LOG_FULL: AckFailure = rejection("conflict", "The session log is full");

/**
 * Tells whether a session's log is too full to take more entries of its clients.
 *
 * @param context - The gateway.
 * @param sessionId - The session.
 * @returns `true` once the log holds {@link MAX_LOG_ENTRIES} entries.
 */
export function isLogFull(context: GatewayContext, sessionId: SessionId): boolean {
  return context.storage.eventLog.latestSeq(sessionId) >= MAX_LOG_ENTRIES;
}

/**
 * Appends an accepted message to the event log, records the activity
 * and tells the instructors.
 *
 * @param context - The gateway.
 * @param joined - The sender.
 * @param entry - The entry to log.
 * @param alongside - A stored change that belongs to the entry: it and the entry are stored in one
 *   transaction, so neither is stored when the other fails.
 * @returns The stored entry with its `seq`.
 */
export function recordEntry(
  context: GatewayContext,
  joined: JoinedClient,
  entry: EventLogEntry,
  alongside?: () => void,
): EventLogEntry {
  const { eventLog, transaction } = context.storage;
  const stored = transaction(() => {
    alongside?.();
    return eventLog.append(joined.sessionId, entry);
  });
  context.activity.touch(joined.sessionId);
  emitEventLogged(context, joined.sessionId, stored);
  // The scenario reads every entry that is not its own: actions of devices, marks, commands.
  context.scenarios.find(joined.sessionId)?.onEntry(stored);
  return stored;
}
