import type { EventLogEntry } from "@openresus/protocol";

import { sessionStartedEntry } from "./event-entry.js";

import type { SessionRecord } from "../storage/index.js";
import type { GatewayContext } from "./gateway-context.js";
import type { ActiveSession } from "./runtime-registry.js";

/** The session after an accepted join, and the log entry if that join started it. */
export interface StartedSession {
  /** The stored session as it is now. */
  readonly record: SessionRecord;
  /** The `sessionStarted` entry, present only for the join that started the session. */
  readonly entry: EventLogEntry | undefined;
}

/**
 * Starts an `idle` session at its first accepted join, whatever the role:
 * the status becomes `running` and `sessionStarted` is appended once (source
 * `server`). Both writes happen in one storage transaction: if either
 * fails, neither is stored. A session that is already `running` or `paused` is
 * left as it is, so a restart or a later join never logs a second start.
 *
 * @param context - The gateway.
 * @param record - The stored session as read for the join.
 * @param active - The session's runtime and time base.
 * @returns The session as it is now and the entry that was appended, if any.
 * @throws {StorageReferenceError} when the session no longer exists.
 * @throws {Error} whatever a failing write throws; nothing of the start is stored then.
 */
export function startIfIdle(
  context: GatewayContext,
  record: SessionRecord,
  active: ActiveSession,
): StartedSession {
  if (record.status !== "idle") {
    return { record, entry: undefined };
  }
  const { eventLog, sessions, transaction } = context.storage;
  return transaction((): StartedSession => {
    const entry = eventLog.append(record.id, sessionStartedEntry(active.time.now()));
    return { record: sessions.updateStatus(record.id, "running") ?? record, entry };
  });
}
