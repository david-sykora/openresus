import type { Clock } from "@openresus/kernel";
import { SOCKET_EVENTS } from "@openresus/protocol";

import { requestWithAck } from "./ack-request.js";
import { OutgoingQueue } from "./outgoing-queue.js";
import { parseOrDrop } from "./payload-validation.js";

import type { OutgoingMessage, QueuedEvent, TransmitResult } from "./outgoing-queue.js";
import type { SessionLogger } from "./session-logger.js";
import type { SessionSocket } from "./session-socket.js";
import type { z } from "zod";

/** The fields every request of the client shares. */
export interface RequestBase {
  readonly socket: SessionSocket;
  readonly clock: Clock;
  readonly logger: SessionLogger;
  readonly timeoutMs: number;
}

/** The part of an acknowledgement the client reads when a message was refused. */
interface AckOutcome {
  readonly ok: boolean;
  readonly error?: string | undefined;
}

/** Schemas of one event a device sends: its payload and its acknowledgement. */
interface SendDefinition {
  readonly payload: z.ZodType;
  readonly ack: z.ZodType<AckOutcome>;
}

/**
 * The schemas of an event that goes through the queue.
 *
 * @param event - `device:action` or `device:event`.
 * @returns Its payload and acknowledgement schemas.
 */
export function queuedDefinition(event: QueuedEvent): SendDefinition {
  return event === "device:action"
    ? SOCKET_EVENTS.clientToServer["device:action"]
    : SOCKET_EVENTS.clientToServer["device:event"];
}

/**
 * Sends one queued message and waits for the answer. A refusal is logged and ends the wait
 * (`refused`); no answer in time asks for a resend (`lost`), and a refusal for the message rate
 * (`rateLimited`) for a resend after a wait (`throttled`).
 *
 * @returns How the send ended.
 */
export async function transmitQueued(
  base: RequestBase,
  message: OutgoingMessage,
): Promise<TransmitResult> {
  const { event } = message;
  const ack = await requestWithAck({
    ...base,
    event,
    payload: message.payload,
    ackSchema: queuedDefinition(event).ack,
  });
  if (ack.ok) {
    return "acknowledged";
  }
  if (ack.error === "timeout") {
    return "lost";
  }
  if (ack.error === "rateLimited") {
    return "throttled";
  }
  base.logger.warn("The server refused a message", { event, error: ack.error ?? "none" });
  return "refused";
}

/**
 * The queue of a device: it sends through {@link transmitQueued} and waits on the local clock.
 *
 * @param base - The transport, the clock and the logger, read when each message is sent.
 * @returns A new queue that is not ready yet.
 */
export function createDeviceQueue(base: () => RequestBase): OutgoingQueue {
  const { clock, logger } = base();
  return new OutgoingQueue({
    transmit: (message): Promise<TransmitResult> => transmitQueued(base(), message),
    logger,
    clock,
  });
}

/**
 * Sends the device status once, now, if the payload is valid. A status is not queued: the
 * next one replaces it.
 *
 * @param base - The transport and the logger.
 * @param payload - The status envelope, not yet validated.
 * @returns Resolves when the answer arrived or the status was dropped.
 */
export async function sendStatusOnce(base: RequestBase, payload: unknown): Promise<void> {
  const definition: SendDefinition = SOCKET_EVENTS.clientToServer["device:status"];
  const valid = parseOrDrop(definition.payload, payload, base.logger, "device:status");
  if (valid === undefined) {
    return;
  }
  const ack = await requestWithAck({
    ...base,
    event: "device:status",
    payload: valid,
    ackSchema: definition.ack,
  });
  if (!ack.ok) {
    base.logger.warn("The server refused a message", {
      event: "device:status",
      error: ack.error ?? "none",
    });
  }
}
