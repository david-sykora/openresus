import type { ClientToServerEventName, ServerToClientEventName } from "@openresus/protocol";

import type { DisconnectReason, SessionSocket } from "./session-socket.js";

/** One message the client sent through the fake socket. */
export interface SentMessage {
  readonly event: ClientToServerEventName;
  readonly payload: unknown;
  /** Delivers an acknowledgement to the client, as the server would. */
  readonly acknowledge: (response: unknown) => void;
}

/** Computes the acknowledgement for a message; `undefined` leaves it unanswered. */
export type Responder = (payload: unknown) => unknown;

/**
 * A {@link SessionSocket} for tests: it records what the client sends, answers
 * with registered responders and lets a test play the server and the network.
 */
export class FakeSessionSocket implements SessionSocket {
  /** Everything the client sent, oldest first. */
  readonly sent: SentMessage[] = [];
  /** How often the client called `connect()`. */
  connectCalls = 0;
  /** How often the client called `disconnect()`. */
  disconnectCalls = 0;

  private readonly connectListeners: (() => void)[] = [];
  private readonly disconnectListeners: ((reason: DisconnectReason) => void)[] = [];
  private readonly connectErrorListeners: (() => void)[] = [];
  private readonly eventListeners = new Map<
    ServerToClientEventName,
    ((payload: unknown) => void)[]
  >();
  private readonly responders = new Map<ClientToServerEventName, Responder>();

  connect(): void {
    this.connectCalls += 1;
  }

  disconnect(): void {
    this.disconnectCalls += 1;
  }

  onConnect(listener: () => void): void {
    this.connectListeners.push(listener);
  }

  onDisconnect(listener: (reason: DisconnectReason) => void): void {
    this.disconnectListeners.push(listener);
  }

  onConnectError(listener: () => void): void {
    this.connectErrorListeners.push(listener);
  }

  onEvent(event: ServerToClientEventName, listener: (payload: unknown) => void): void {
    this.eventListeners.set(event, [...(this.eventListeners.get(event) ?? []), listener]);
  }

  emit(
    event: ClientToServerEventName,
    payload: unknown,
    acknowledge: (response: unknown) => void,
  ): void {
    this.sent.push({ event, payload, acknowledge });
    const response = this.responders.get(event)?.(payload);
    if (response !== undefined) {
      acknowledge(response);
    }
  }

  /** Answers every later `event` message at once with the result of `responder`. */
  respondTo(event: ClientToServerEventName, responder: Responder): void {
    this.responders.set(event, responder);
  }

  /** The messages sent with this event name. */
  sentOf(event: ClientToServerEventName): readonly SentMessage[] {
    return this.sent.filter((message) => message.event === event);
  }

  /** The transport (re)connected. */
  simulateConnect(): void {
    this.connectListeners.forEach((listener) => {
      listener();
    });
  }

  /** The transport lost or closed the connection. */
  simulateDisconnect(reason: DisconnectReason): void {
    this.disconnectListeners.forEach((listener) => {
      listener(reason);
    });
  }

  /** A connection attempt failed. */
  simulateConnectError(): void {
    this.connectErrorListeners.forEach((listener) => {
      listener();
    });
  }

  /** The server pushed an event with this raw payload. */
  receive(event: ServerToClientEventName, payload: unknown): void {
    (this.eventListeners.get(event) ?? []).forEach((listener) => {
      listener(payload);
    });
  }
}
