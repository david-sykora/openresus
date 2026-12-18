import type { AckFailure } from "@openresus/protocol";

import { rejection, sendAck } from "./ack.js";

import type { AckReply } from "./ack.js";
import type { GatewayContext, RejectedMessageLog } from "./gateway-context.js";
import type { JoinedClient, SessionSocket } from "./socket-types.js";
import type { z } from "zod";

/** The arguments of an event as received, before any check. */
export interface RawMessage {
  /** The payload. */
  readonly payload: unknown;
  /** The acknowledgement callback, if the client passed one. */
  readonly ack: unknown;
}

/** Registers work that runs after the acknowledgement has been sent (only for an accepted message). */
export type AfterReply = (action: () => void) => void;

/** How one client event is checked and handled. */
export interface ReceiveSpec<TPayload, TJoined extends JoinedClient> {
  /** The event name. */
  readonly event: string;
  /** Schema of the payload (SE-01). */
  readonly schema: z.ZodType<TPayload>;
  /** Returns the sender narrowed to the roles that may send this event, `undefined` for any other role. */
  readonly selectRole: (joined: JoinedClient) => TJoined | undefined;
  /**
   * Acts on a message that passed every check; returns the acknowledgement. Work that
   * must not happen before the sender has its answer (closing connections) is
   * registered with `after`.
   */
  readonly handle: (joined: TJoined, payload: TPayload, after: AfterReply) => AckReply;
}

function rejectionLog(
  socket: SessionSocket,
  event: string,
  failure: AckFailure,
  fields: readonly string[],
): RejectedMessageLog {
  const { joined } = socket.data;
  return {
    event,
    error: failure.error,
    reason: failure.message ?? "",
    socketId: socket.id,
    role: joined?.role,
    sessionId: joined?.sessionId,
    ...(fields.length === 0 ? {} : { fields }),
  };
}

interface InvalidPayload {
  readonly kind: "invalid";
  /** Paths of the fields that failed validation. */
  readonly fields: readonly string[];
}

interface Replied {
  readonly kind: "replied";
  readonly reply: AckReply;
}

function check<TPayload, TJoined extends JoinedClient>(
  socket: SessionSocket,
  spec: ReceiveSpec<TPayload, TJoined>,
  payload: unknown,
  after: AfterReply,
): InvalidPayload | Replied {
  const { joined } = socket.data;
  if (joined === undefined) {
    return { kind: "replied", reply: rejection("unauthorized", "Join a session first") };
  }
  const sender = spec.selectRole(joined);
  if (sender === undefined) {
    return {
      kind: "replied",
      reply: rejection("unauthorized", "This role may not send this event"),
    };
  }
  const parsed = spec.schema.safeParse(payload);
  if (!parsed.success) {
    return { kind: "invalid", fields: parsed.error.issues.map((issue) => issue.path.join(".")) };
  }
  return { kind: "replied", reply: spec.handle(sender, parsed.data, after) };
}

function runAfterReply(
  context: GatewayContext,
  event: string,
  actions: readonly (() => void)[],
): void {
  for (const action of actions) {
    try {
      action();
    } catch (error: unknown) {
      // The sender already has its answer; the failure is logged and the next action still runs.
      context.logger.error({ err: error, event }, "finishing a message failed");
    }
  }
}

/**
 * Receives one client event: checks that the socket has joined and that its
 * role may send the event, validates the payload (SE-01, SE-04), lets the
 * handler act, and answers. A refused message gets an error acknowledgement
 * and a bounded `warn` log entry (never with the payload, see `SocketGuard`), and repeated
 * refusals for misuse close the socket; an unexpected failure gets
 * `internal`. Nothing thrown here reaches the socket. Work the handler
 * registered with `after` runs once the acknowledgement has been sent.
 *
 * @param context - The gateway.
 * @param socket - The sending socket.
 * @param spec - How the event is checked and handled.
 * @param message - The event's arguments as received.
 */
export function receive<TPayload, TJoined extends JoinedClient>(
  context: GatewayContext,
  socket: SessionSocket,
  spec: ReceiveSpec<TPayload, TJoined>,
  message: RawMessage,
): void {
  const deferred: (() => void)[] = [];
  let accepted = false;
  try {
    const checked = check(socket, spec, message.payload, (action) => {
      deferred.push(action);
    });
    const reply =
      checked.kind === "invalid" ? rejection("invalidPayload", "Invalid payload") : checked.reply;
    if (reply.ok) {
      sendAck(message.ack, reply);
      accepted = true;
    } else {
      const fields = checked.kind === "invalid" ? checked.fields : [];
      const log = rejectionLog(socket, spec.event, reply, fields);
      context.guard.refuse(socket, log, "socket message rejected", () => {
        sendAck(message.ack, reply);
      });
    }
  } catch (error: unknown) {
    // A failing handler must not crash the socket: log it and tell the sender `internal`.
    context.logger.error({ err: error, event: spec.event }, "handling a message failed");
    sendAck(message.ack, rejection("internal", "Internal error"));
  }
  if (accepted) {
    runAfterReply(context, spec.event, deferred);
  }
}
