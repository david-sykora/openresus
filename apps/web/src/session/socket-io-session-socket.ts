import { io } from "socket.io-client";

import type { SessionSocket } from "./session-socket.js";

/** Namespace of the session gateway (docs/architecture/protocol.md). */
export const SESSION_NAMESPACE = "/session";

/**
 * Connects to the session gateway of the server this page came from. The
 * socket does not connect until `connect()` is called.
 */
export function createBrowserSessionSocket(): SessionSocket {
  const socket = io(SESSION_NAMESPACE, { autoConnect: false });
  return {
    connect(): void {
      socket.connect();
    },
    disconnect(): void {
      socket.disconnect();
    },
    onConnect(listener): void {
      socket.on("connect", listener);
    },
    onDisconnect(listener): void {
      socket.on("disconnect", listener);
    },
    onConnectError(listener): void {
      socket.on("connect_error", listener);
    },
    onEvent(event, listener): void {
      socket.on(event, listener);
    },
    emit(event, payload, acknowledge): void {
      socket.emit(event, payload, acknowledge);
    },
  };
}
