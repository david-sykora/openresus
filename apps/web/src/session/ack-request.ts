import type { Clock } from "@openresus/kernel";
import type { ClientToServerEventName } from "@openresus/protocol";

import { parseOrDrop } from "./payload-validation.js";

import type { SessionLogger } from "./session-logger.js";
import type { SessionSocket } from "./session-socket.js";
import type { z } from "zod";

/** Failures the client itself detects, besides the error codes of the server. */
export type LocalFailureCode = "timeout" | "invalidAck" | "unavailable";

/** A request that got no usable acknowledgement. */
export interface LocalFailure {
  readonly ok: false;
  readonly error: LocalFailureCode;
}

/** What {@link requestWithAck} needs. */
export interface AckRequestOptions<TSchema extends z.ZodType> {
  readonly socket: SessionSocket;
  /** Runs the timeout. */
  readonly clock: Clock;
  readonly logger: SessionLogger;
  /** Milliseconds to wait for the acknowledgement. */
  readonly timeoutMs: number;
  readonly event: ClientToServerEventName;
  /** Payload, already validated by the caller. */
  readonly payload: unknown;
  /** Schema of the acknowledgement. */
  readonly ackSchema: TSchema;
}

/**
 * Sends an event and waits for its acknowledgement. The acknowledgement is
 * validated with `ackSchema`; the promise never rejects.
 *
 * @returns The parsed acknowledgement, or a {@link LocalFailure} when none
 *   arrived in time (`timeout`) or it did not match the schema (`invalidAck`).
 */
export function requestWithAck<TSchema extends z.ZodType>(
  options: AckRequestOptions<TSchema>,
): Promise<z.output<TSchema> | LocalFailure> {
  const { socket, clock, logger, timeoutMs, event, payload, ackSchema } = options;
  return new Promise((resolve) => {
    let settled = false;
    const timer = clock.setTimeout(() => {
      if (!settled) {
        settled = true;
        logger.warn("No acknowledgement in time", { event });
        resolve({ ok: false, error: "timeout" });
      }
    }, timeoutMs);
    socket.emit(event, payload, (response) => {
      if (settled) {
        return;
      }
      settled = true;
      clock.clearTimeout(timer);
      const parsed = parseOrDrop(ackSchema, response, logger, `${event} acknowledgement`);
      resolve(parsed ?? { ok: false, error: "invalidAck" });
    });
  });
}
