import { SOCKET_EVENTS } from "@openresus/protocol";
import type {
  DeviceCommand,
  DeviceRemoved,
  PatientSnapshot,
  SessionState,
} from "@openresus/protocol";

import { parseOrDrop } from "./payload-validation.js";

import type { SessionLogger } from "./session-logger.js";
import type { SessionSocket } from "./session-socket.js";
import type { ZodType } from "zod";

/** What the client does with the messages the server pushes. */
export interface IncomingHandlers {
  /** A valid `patient:snapshot`. */
  readonly onSnapshot: (snapshot: PatientSnapshot) => void;
  /** A valid `session:state`. */
  readonly onSessionState: (state: SessionState) => void;
  /**
   * The schema of the commands of the model this client joined as, `undefined` before the join.
   * A `device:command` is validated with it.
   */
  readonly commandSchema: () => ZodType<DeviceCommand> | undefined;
  /** A valid `device:command`. */
  readonly onCommand: (command: DeviceCommand) => void;
  /** A valid `device:removed`: the instructor removed a device instance. */
  readonly onRemoved: (notice: DeviceRemoved) => void;
}

/**
 * Subscribes to the events a device receives. Every payload is validated with
 * its protocol schema; one that does not match is logged and dropped.
 */
export function subscribeIncoming(
  socket: SessionSocket,
  logger: SessionLogger,
  handlers: IncomingHandlers,
): void {
  socket.onEvent("patient:snapshot", (payload) => {
    const snapshot = parseOrDrop(
      SOCKET_EVENTS.serverToClient["patient:snapshot"].payload,
      payload,
      logger,
      "patient:snapshot",
    );
    if (snapshot !== undefined) {
      handlers.onSnapshot(snapshot);
    }
  });
  socket.onEvent("session:state", (payload) => {
    const state = parseOrDrop(
      SOCKET_EVENTS.serverToClient["session:state"].payload,
      payload,
      logger,
      "session:state",
    );
    if (state !== undefined) {
      handlers.onSessionState(state);
    }
  });
  socket.onEvent("device:command", (payload) => {
    const schema = handlers.commandSchema();
    if (schema === undefined) {
      logger.warn("Dropped a device command before the join", { source: "device:command" });
      return;
    }
    const command = parseOrDrop(schema, payload, logger, "device:command");
    if (command !== undefined) {
      handlers.onCommand(command);
    }
  });
  socket.onEvent("device:removed", (payload) => {
    const notice = parseOrDrop(
      SOCKET_EVENTS.serverToClient["device:removed"].payload,
      payload,
      logger,
      "device:removed",
    );
    if (notice !== undefined) {
      handlers.onRemoved(notice);
    }
  });
}
