import type { AckFailure, ErrorCode } from "@openresus/protocol";

/** What a client's acknowledgement callback receives. */
export type AckCallback = (result: object) => void;

/** Success reply of an acknowledged event: `{ ok: true }` plus the fields of that event. */
export interface AckSuccessReply {
  readonly ok: true;
  readonly [field: string]: unknown;
}

/** What a handler answers: a success reply or a failure. */
export type AckReply = AckSuccessReply | AckFailure;

/**
 * Tells whether a value a client passed as acknowledgement callback is one.
 * A client may emit without a callback, or with something that is not a function.
 *
 * @param value - The last argument of the event, as received.
 * @returns `true` when it can be called.
 */
export function isAckCallback(value: unknown): value is AckCallback {
  return typeof value === "function";
}

/**
 * Builds the failure acknowledgement. The message must be fixed text: it
 * never echoes what the client sent.
 *
 * @param error - The error code.
 * @param message - Fixed explanation for the client.
 * @returns `{ ok: false, error, message }`.
 */
export function rejection(error: ErrorCode, message: string): AckFailure {
  return { ok: false, error, message };
}

/**
 * Answers an event, if the client asked for an answer.
 *
 * @param ack - The acknowledgement callback as received (anything).
 * @param reply - The answer.
 */
export function sendAck(ack: unknown, reply: object): void {
  if (isAckCallback(ack)) {
    ack(reply);
  }
}
