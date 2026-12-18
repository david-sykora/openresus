import { buildSessionState, sessionRoom } from "./broadcast.js";

import type { GatewayContext } from "./gateway-context.js";
import type { SessionSocket } from "./socket-types.js";

/**
 * Handles the disconnection of a socket: forgets it, marks a
 * device that has no other socket as not connected and tells the session's
 * remaining sockets with `session:state`. A session that has ended gets no
 * state broadcast: its sockets are all being closed.
 *
 * @param context - The gateway.
 * @param socket - The socket that disconnected.
 */
export function handleDisconnect(context: GatewayContext, socket: SessionSocket): void {
  const { joined } = socket.data;
  if (joined === undefined) {
    return;
  }
  try {
    if (joined.role === "device") {
      const gone = context.presence.removeDevice(
        joined.sessionId,
        joined.deviceInstanceId,
        socket.id,
      );
      if (gone) {
        context.storage.sessionDevices.setConnected(
          joined.sessionId,
          joined.deviceInstanceId,
          false,
        );
      }
    } else {
      context.presence.removeInstructor(joined.sessionId, socket.id);
    }
    const state = buildSessionState(context, joined.sessionId);
    if (state.status !== "ended") {
      context.nsp.to(sessionRoom(joined.sessionId)).emit("session:state", state);
    }
  } catch (error: unknown) {
    // A failure while cleaning up must not stop the process; log it.
    context.logger.error({ err: error, event: "disconnect" }, "handling a disconnect failed");
  }
}
