import { SessionTimeMsSchema } from "@openresus/protocol";
import type { SessionId, SessionTimeMs } from "@openresus/protocol";

import { emitEventLogged, emitSessionState, sessionRoom } from "./broadcast.js";
import { sessionEndedEntry } from "./event-entry.js";
import { activateSession } from "./session-activation.js";

import type { GatewayContext } from "./gateway-context.js";

/**
 * The session time of the end. A session without a runtime in this process
 * (nobody joined since a restart) gets one for a moment, so its time is
 * computed by the same rule as everywhere else; a purged session has none.
 */
function endTime(context: GatewayContext, sessionId: SessionId): SessionTimeMs {
  const record = context.storage.sessions.findById(sessionId);
  const active = context.registry.find(sessionId) ?? (record && activateSession(context, record));
  return active?.time.now() ?? SessionTimeMsSchema.parse(0);
}

/**
 * Closes a session that has ended, whether the expiry job ended it or the
 * instructor's `endSession` command did; the stored status is already
 * `ended`. Appends a
 * `sessionEnded` event (source `server`) to the log and sends it to the
 * instructors, sends `session:state` (status `ended`) to the room, disconnects
 * the room's sockets and releases the session's runtime.
 *
 * @param context - The gateway.
 * @param sessionId - The session that ended.
 */
export function endSession(context: GatewayContext, sessionId: SessionId): void {
  try {
    const sessionTimeMs = endTime(context, sessionId);
    const entry = context.storage.eventLog.append(sessionId, sessionEndedEntry(sessionTimeMs));
    emitEventLogged(context, sessionId, entry);
  } catch (error: unknown) {
    // The log entry is lost, but the connections must still be closed; log the failure.
    context.logger.error({ err: error, event: "sessionEnded" }, "logging the session end failed");
  }
  emitSessionState(context, sessionId);
  context.nsp.in(sessionRoom(sessionId)).disconnectSockets(true);
  context.scenarios.detach(sessionId);
  context.registry.release(sessionId);
  context.presence.clear(sessionId);
  context.deviceState.clear(sessionId);
  context.activity.forget(sessionId);
}
