import type { ClientToServerEventName, ServerToClientEventName } from "@openresus/protocol";

/** Why a socket closed, as the transport reports it (for example `io server disconnect`). */
export type DisconnectReason = string;

/** The reason the transport gives when the server closed the connection on purpose. */
export const SERVER_DISCONNECT_REASON: DisconnectReason = "io server disconnect";

/**
 * The part of a Socket.IO client the session client uses. Payloads are `unknown`
 * on purpose: the session client validates every one with the protocol schemas
 * (TS-61), so the transport carries no types it cannot vouch for.
 */
export interface SessionSocket {
  /** Starts connecting; the transport reconnects by itself after a lost connection. */
  connect(): void;
  /** Closes the connection for good; no reconnection follows. */
  disconnect(): void;
  /** Called after every successful (re)connection. */
  onConnect(listener: () => void): void;
  /** Called when the connection is lost or closed. */
  onDisconnect(listener: (reason: DisconnectReason) => void): void;
  /** Called when a connection attempt fails. */
  onConnectError(listener: () => void): void;
  /** Called with the raw payload of an event the server sends. */
  onEvent(event: ServerToClientEventName, listener: (payload: unknown) => void): void;
  /** Sends an event and passes the raw acknowledgement to `acknowledge`. */
  emit(
    event: ClientToServerEventName,
    payload: unknown,
    acknowledge: (response: unknown) => void,
  ): void;
}
