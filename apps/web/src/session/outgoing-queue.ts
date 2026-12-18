import type { Clock, TimerHandle } from "@openresus/kernel";

import type { SessionLogger } from "./session-logger.js";

/** The most messages the queue holds; when it is full the oldest message is dropped. */
export const MAX_QUEUED_MESSAGES = 512;

/**
 * Wait before a message the server refused with `rateLimited` is sent again, in milliseconds. The
 * budget of a device socket refills at 20 messages a second, so after a second the next ones pass.
 */
export const RATE_LIMIT_RETRY_MS = 1000;

/** The events a device sends through the queue. */
export type QueuedEvent = "device:action" | "device:event";

/** A validated message that waits for its acknowledgement. */
export interface OutgoingMessage {
  readonly event: QueuedEvent;
  /** The payload, already validated by the caller. */
  readonly payload: unknown;
}

/**
 * How one send ended.
 *
 * - `acknowledged`: the server accepted the message.
 * - `refused`: the server answered with an error; the message is not sent again.
 * - `lost`: no usable answer arrived in time; the message is sent again.
 * - `throttled`: the server refused it with `rateLimited`; the message is kept and sent again
 *   after {@link RATE_LIMIT_RETRY_MS}.
 */
export type TransmitResult = "acknowledged" | "refused" | "lost" | "throttled";

/** What {@link OutgoingQueue} needs. */
export interface OutgoingQueueOptions {
  /** Sends one message and reports how it ended; never rejects. */
  readonly transmit: (message: OutgoingMessage) => Promise<TransmitResult>;
  /** Receives a warning when a message is dropped because the queue is full. */
  readonly logger: SessionLogger;
  /** Runs the wait before a throttled message is sent again. */
  readonly clock: Clock;
  /** The most messages to hold; defaults to {@link MAX_QUEUED_MESSAGES}. */
  readonly limit?: number;
}

/**
 * The messages a device sends, kept in order until the server has answered each one.
 *
 * One message is in flight at a time, so the server sees them in the order they were queued.
 * While the queue is not ready (the client is not joined) it only holds messages. Every
 * `setReady(true)` sends the oldest message again, because an answer that was lost with the
 * old connection will never arrive; the server ignores a repeated device action. A message over
 * the message rate of the server waits a second at the head of the queue, so a long queue after a
 * reconnect drains at the rate the server accepts and loses nothing.
 */
export class OutgoingQueue {
  private readonly messages: OutgoingMessage[] = [];
  private readonly limit: number;
  private ready = false;
  private inFlight = false;
  /** The pending wait before a throttled message is sent again. */
  private retry: TimerHandle | undefined;
  /** Changes whenever the readiness changes; the result of an older send is ignored. */
  private generation = 0;

  constructor(private readonly options: OutgoingQueueOptions) {
    this.limit = options.limit ?? MAX_QUEUED_MESSAGES;
  }

  /** How many messages wait for an answer, the one in flight included. */
  get size(): number {
    return this.messages.length;
  }

  /** Adds a message at the end and sends it when it is the only one and the queue is ready. */
  enqueue(message: OutgoingMessage): void {
    this.messages.push(message);
    if (this.messages.length > this.limit) {
      this.messages.shift();
      this.options.logger.warn("Dropped the oldest queued message", { limit: this.limit });
    }
    this.pump();
  }

  /** Says whether the client is joined; becoming ready sends the oldest message (again). */
  setReady(ready: boolean): void {
    this.generation += 1;
    this.cancelRetry();
    this.ready = ready;
    this.inFlight = false;
    this.pump();
  }

  /** Drops every message and stops sending. */
  clear(): void {
    this.messages.length = 0;
    this.setReady(false);
  }

  private pump(): void {
    const head = this.messages[0];
    if (!this.ready || this.inFlight || head === undefined) {
      return;
    }
    this.inFlight = true;
    const generation = this.generation;
    void this.options.transmit(head).then((result) => {
      if (generation !== this.generation) {
        return;
      }
      if (result === "throttled") {
        this.retry = this.options.clock.setTimeout(() => {
          this.retry = undefined;
          this.inFlight = false;
          this.pump();
        }, RATE_LIMIT_RETRY_MS);
        return;
      }
      this.inFlight = false;
      if (result !== "lost" && this.messages[0] === head) {
        this.messages.shift();
      }
      this.pump();
    });
  }

  private cancelRetry(): void {
    if (this.retry !== undefined) {
      this.options.clock.clearTimeout(this.retry);
      this.retry = undefined;
    }
  }
}
