import { SOCKET_EVENTS } from "@openresus/protocol";
import type {
  DeviceConditionsEnvelope,
  DeviceStatusEnvelope,
  EventLogEntry,
  PatientSnapshot,
  PatientTrends,
  ScenarioProgress,
  SessionState,
  ShockState,
} from "@openresus/protocol";

import { parseOrDrop } from "../../session/payload-validation.js";

import type { SessionLogger } from "../../session/session-logger.js";
import type { SessionSocket } from "../../session/session-socket.js";

/** Where a validated server event is delivered. Listeners are registered once. */
export interface InstructorEventHandlers {
  onSnapshot(snapshot: PatientSnapshot): void;
  onSessionState(state: SessionState): void;
  onStatus(status: DeviceStatusEnvelope): void;
  onConditions(conditions: DeviceConditionsEnvelope): void;
  onTrends(trends: PatientTrends): void;
  onShockState(state: ShockState): void;
  onScenarioProgress(progress: ScenarioProgress): void;
  onLogged(entry: EventLogEntry): void;
  onConnect(): void;
  onDisconnect(reason: string): void;
  onConnectError(): void;
}

/**
 * Registers every server listener once. `parseOrDrop` drops an invalid payload
 * with a warning and does not call the handler.
 */
export function bindInstructorEvents(
  socket: SessionSocket,
  logger: SessionLogger,
  handlers: InstructorEventHandlers,
): void {
  socket.onEvent("patient:snapshot", (payload) => {
    const received = parseOrDrop(
      SOCKET_EVENTS.serverToClient["patient:snapshot"].payload,
      payload,
      logger,
      "patient:snapshot",
    );
    if (received !== undefined) {
      handlers.onSnapshot(received);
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
  bindReports(socket, logger, handlers);
  bindShockState(socket, logger, handlers);
  bindScenarioProgress(socket, logger, handlers);
  socket.onConnect(() => {
    handlers.onConnect();
  });
  socket.onDisconnect((reason) => {
    handlers.onDisconnect(reason);
  });
  socket.onConnectError(() => {
    handlers.onConnectError();
  });
}

function bindShockState(
  socket: SessionSocket,
  logger: SessionLogger,
  handlers: InstructorEventHandlers,
): void {
  socket.onEvent("shock:state", (payload) => {
    const state = parseOrDrop(
      SOCKET_EVENTS.serverToClient["shock:state"].payload,
      payload,
      logger,
      "shock:state",
    );
    if (state !== undefined) {
      handlers.onShockState(state);
    }
  });
}

function bindScenarioProgress(
  socket: SessionSocket,
  logger: SessionLogger,
  handlers: InstructorEventHandlers,
): void {
  socket.onEvent("scenario:progress", (payload) => {
    const progress = parseOrDrop(
      SOCKET_EVENTS.serverToClient["scenario:progress"].payload,
      payload,
      logger,
      "scenario:progress",
    );
    if (progress !== undefined) {
      handlers.onScenarioProgress(progress);
    }
  });
}

function bindReports(
  socket: SessionSocket,
  logger: SessionLogger,
  handlers: InstructorEventHandlers,
): void {
  socket.onEvent("device:status", (payload) => {
    const status = parseOrDrop(
      SOCKET_EVENTS.serverToClient["device:status"].payload,
      payload,
      logger,
      "device:status",
    );
    if (status !== undefined) {
      handlers.onStatus(status);
    }
  });
  socket.onEvent("device:conditions", (payload) => {
    const conditions = parseOrDrop(
      SOCKET_EVENTS.serverToClient["device:conditions"].payload,
      payload,
      logger,
      "device:conditions",
    );
    if (conditions !== undefined) {
      handlers.onConditions(conditions);
    }
  });
  socket.onEvent("patient:trends", (payload) => {
    const trends = parseOrDrop(
      SOCKET_EVENTS.serverToClient["patient:trends"].payload,
      payload,
      logger,
      "patient:trends",
    );
    if (trends !== undefined) {
      handlers.onTrends(trends);
    }
  });
  socket.onEvent("event:logged", (payload) => {
    const entry = parseOrDrop(
      SOCKET_EVENTS.serverToClient["event:logged"].payload,
      payload,
      logger,
      "event:logged",
    );
    if (entry !== undefined) {
      handlers.onLogged(entry);
    }
  });
}
