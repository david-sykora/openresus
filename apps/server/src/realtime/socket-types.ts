import type {
  ClientToServerEvents,
  DeviceId,
  DeviceInstanceId,
  ServerToClientEvents,
  SessionId,
} from "@openresus/protocol";

import type { ActiveSession } from "./runtime-registry.js";
import type { Namespace, Server, Socket } from "socket.io";

/** A device socket that has joined a session. */
export interface JoinedDevice {
  readonly role: "device";
  /** The session joined. */
  readonly sessionId: SessionId;
  /** The runtime and time base of the session. */
  readonly active: ActiveSession;
  /** The device model. */
  readonly deviceId: DeviceId;
  /** The identity of this device tab in the session. */
  readonly deviceInstanceId: DeviceInstanceId;
}

/** An instructor socket that has joined a session. */
export interface JoinedInstructor {
  readonly role: "instructor";
  /** The session joined. */
  readonly sessionId: SessionId;
  /** The runtime and time base of the session. */
  readonly active: ActiveSession;
}

/** What the server knows about a socket after a successful join. */
export type JoinedClient = JoinedDevice | JoinedInstructor;

/** Per-socket data (`socket.data`): set by the one successful join. */
export interface SocketData {
  joined?: JoinedClient;
}

/** The server never listens to events between servers. */
export type NoServerSideEvents = Record<string, never>;

/** The Socket.IO server with the protocol's event interfaces. */
export type SessionServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  NoServerSideEvents,
  SocketData
>;

/** The `/session` namespace. */
export type SessionNamespace = Namespace<
  ClientToServerEvents,
  ServerToClientEvents,
  NoServerSideEvents,
  SocketData
>;

/** A socket of the `/session` namespace. */
export type SessionSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  NoServerSideEvents,
  SocketData
>;
