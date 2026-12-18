import { Server } from "socket.io";

import type { Clock, WallClock } from "@openresus/kernel";
import { SOCKET_EVENTS } from "@openresus/protocol";
import type { AckFailure } from "@openresus/protocol";

import { isAckCallback, rejection } from "./ack.js";
import { handleDisconnect } from "./disconnect.js";
import { registerMessageHandlers } from "./handlers.js";
import { createJoinRateLimiter } from "./join-rate-limiter.js";
import { handleJoin } from "./join.js";
import { SessionPresence } from "./presence.js";
import { createRuntimeRegistry } from "./runtime-registry.js";
import { createScenarioImportPort } from "./scenario/scenario-import-select.js";
import { ScenarioStore } from "./scenario/scenario-store.js";
import { SessionActivity } from "./session-activity.js";
import { DeviceStateStore } from "./session-device-state.js";
import { endSession } from "./session-end.js";
import {
  DEVICE_MESSAGES_PER_SECOND,
  INSTRUCTOR_MESSAGES_PER_SECOND,
  SocketGuard,
} from "./socket-guard.js";

import type { ServerConfig } from "../config/config.js";
import type { SessionEndFeed } from "../domain/sessions/session-end-feed.js";
import type { ServerInstance } from "../http/server-types.js";
import type {
  GatewayContext,
  GatewayLogger,
  GatewayStorage,
  RejectedMessageLog,
} from "./gateway-context.js";
import type { ScenarioImportPort } from "./scenario/scenario-import-select.js";
import type { RuntimeFactory } from "./session-runtime.js";
import type { SessionServer, SessionSocket } from "./socket-types.js";
import type { IncomingMessage } from "node:http";

/** Largest accepted socket message: 64 KiB, the same as the HTTP body limit (SE-11). */
export const MAX_SOCKET_MESSAGE_BYTES = 64 * 1024;

/** Path of the Socket.IO namespace devices and instructors connect to. */
export const SESSION_NAMESPACE = "/session";

const KNOWN_CLIENT_EVENTS: ReadonlySet<string> = new Set(Object.keys(SOCKET_EVENTS.clientToServer));

/** What {@link attachGateway} needs. */
export interface GatewayOptions {
  /** Validated configuration (public origin, socket limits, proxy trust). */
  readonly config: ServerConfig;
  /** Monotonic time source of the sessions' time bases and the join rate limit. */
  readonly clock: Clock;
  /** Wall clock that tells how old a session is when its time base starts. */
  readonly wallClock: WallClock;
  /** The repositories the gateway uses. */
  readonly storage: GatewayStorage;
  /** Where the gateway logs. */
  readonly logger: GatewayLogger;
  /** Tells the gateway which sessions the expiry job ended. */
  readonly sessionEnds: SessionEndFeed;
  /** Creates the runtime of a session; the runtime decides when its snapshots are published. */
  readonly createRuntime: RuntimeFactory;
}

/** The attached Socket.IO server. */
export interface Gateway {
  /** The Socket.IO server; it is closed together with the application. */
  readonly server: SessionServer;
  /** What the REST route of the scenario import asks of the gateway (SI-08). */
  readonly scenarioImport: ScenarioImportPort;
}

/**
 * Tells whether a request with this `Origin` header may connect (SE-10). A
 * browser always sends its origin, so a page of another site is refused; a
 * client that sends none (a native or test client) is not a browser page and is
 * let through.
 *
 * @param origin - The `Origin` header, `undefined` when there is none.
 * @param publicOrigins - The allowed origins (`PUBLIC_ORIGIN`).
 * @returns Whether the connection may proceed.
 */
export function isOriginAllowed(
  origin: string | undefined,
  publicOrigins: readonly string[],
): boolean {
  return origin === undefined || publicOrigins.includes(origin);
}

function refusalOf(socket: SessionSocket, event: string, failure: AckFailure): RejectedMessageLog {
  const { joined } = socket.data;
  return {
    event,
    error: failure.error,
    reason: failure.message ?? "",
    socketId: socket.id,
    role: joined?.role,
    sessionId: joined?.sessionId,
  };
}

function refuse(
  context: GatewayContext,
  socket: SessionSocket,
  packet: readonly unknown[],
  failure: AckFailure,
): void {
  const [event] = packet;
  const name = typeof event === "string" ? event : "";
  context.guard.refuse(socket, refusalOf(socket, name, failure), "socket message rejected", () => {
    const ack = packet.length > 1 ? packet.at(-1) : undefined;
    if (isAckCallback(ack)) {
      ack(failure);
    }
  });
}

function messagesPerSecond(socket: SessionSocket): number {
  return socket.data.joined?.role === "instructor"
    ? INSTRUCTOR_MESSAGES_PER_SECOND
    : DEVICE_MESSAGES_PER_SECOND;
}

function onConnection(context: GatewayContext, socket: SessionSocket): void {
  // Before any handler: a message over the rate of the sender's role is refused unread (SE-11).
  socket.use((packet, next): void => {
    if (context.guard.takeMessage(socket.id, messagesPerSecond(socket))) {
      next();
    } else {
      refuse(context, socket, packet, rejection("rateLimited", "Too many messages"));
    }
  });
  socket.on("session:join", (payload: unknown, ack?: unknown): void => {
    handleJoin(context, socket, payload, ack);
  });
  registerMessageHandlers(context, socket);
  socket.onAny((event: string, ...args: unknown[]): void => {
    if (!KNOWN_CLIENT_EVENTS.has(event)) {
      refuse(context, socket, [event, ...args], rejection("invalidPayload", "Unknown event"));
    }
  });
  socket.on("disconnect", (): void => {
    context.guard.forget(socket.id);
    handleDisconnect(context, socket);
  });
}

/**
 * Attaches the Socket.IO gateway to the application's HTTP server.
 *
 * Devices and instructors connect to the `/session` namespace, join one
 * session with one role and exchange validated messages with the session's
 * runtime. The server is typed with the protocol's event interfaces, accepts
 * only the `PUBLIC_ORIGIN` origins (CORS and `allowRequest`, SE-10), limits messages to
 * 64 KiB (SE-11), sends every snapshot a session's runtime publishes to the
 * session's room, closes the connections of sessions the expiry job ends, and
 * is closed with the application.
 *
 * @param app - The application whose HTTP server is used.
 * @param options - Configuration, clock, storage, logger and the session end feed.
 * @returns The attached server.
 */
export function attachGateway(app: ServerInstance, options: GatewayOptions): Gateway {
  const { publicOrigins } = options.config;
  const server: SessionServer = new Server(app.server, {
    maxHttpBufferSize: MAX_SOCKET_MESSAGE_BYTES,
    cors: { origin: [...publicOrigins] },
    allowRequest: (request: IncomingMessage, callback): void => {
      const allowed = isOriginAllowed(request.headers.origin, publicOrigins);
      callback(allowed ? null : "Origin not allowed", allowed);
    },
  });
  const nsp = server.of(SESSION_NAMESPACE);
  const context: GatewayContext = {
    nsp,
    storage: options.storage,
    registry: createRuntimeRegistry({
      clock: options.clock,
      wallClock: options.wallClock,
      createRuntime: options.createRuntime,
    }),
    presence: new SessionPresence(),
    deviceState: new DeviceStateStore(),
    scenarios: new ScenarioStore(options.clock),
    clock: options.clock,
    joinLimiter: createJoinRateLimiter(options.clock),
    guard: new SocketGuard(options.clock, options.logger),
    activity: new SessionActivity(options.clock, options.storage.sessions),
    limits: {
      maxDevicesPerSession: options.config.maxDevicesPerSession,
      maxInstructorsPerSession: options.config.maxInstructorsPerSession,
    },
    trustProxy: options.config.trustProxy,
    logger: options.logger,
  };
  nsp.on("connection", (socket) => {
    onConnection(context, socket);
  });
  const stopListening = options.sessionEnds.subscribe((sessionId) => {
    endSession(context, sessionId);
  });
  // Fastify runs user `onClose` hooks before it stops the HTTP server and waits for in-flight
  // requests, so the cleanup belongs in `preClose`: it starts when the shutdown starts.
  // Only the transports close: a client sees a lost connection and joins again when the server is
  // back, as after a crash. Ending the sockets themselves would tell the clients to stay away.
  app.addHook("preClose", (done) => {
    stopListening();
    server.engine.close();
    context.scenarios.detachAll();
    context.registry.releaseAll();
    done();
  });
  return { server, scenarioImport: createScenarioImportPort(context) };
}
