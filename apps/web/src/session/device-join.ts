import { SOCKET_EVENTS, estimateClockOffset } from "@openresus/protocol";
import type { DeviceJoin, DeviceJoinAck } from "@openresus/protocol";

import { requestWithAck } from "./ack-request.js";

import type { RequestBase } from "./message-transport.js";
import type { JoinFailure } from "./session-types.js";

/** The server accepted the join of a device; the times are those of the round trip. */
export interface DeviceJoinAccepted {
  readonly ok: true;
  readonly ack: DeviceJoinAck;
  /** Local time the join was sent. */
  readonly sentAt: number;
  /** Local time the acknowledgement arrived. */
  readonly receivedAt: number;
}

/**
 * Sends the join of a device and checks the answer. The promise never rejects.
 *
 * @param base - The socket, the clock, the logger and the acknowledgement timeout.
 * @param request - The join message.
 * @returns The acknowledgement with the round trip, or why the join failed.
 */
export async function requestDeviceJoin(
  base: RequestBase,
  request: DeviceJoin,
): Promise<DeviceJoinAccepted | JoinFailure> {
  const sentAt = base.clock.now();
  const ack = await requestWithAck({
    ...base,
    event: "session:join",
    payload: request,
    ackSchema: SOCKET_EVENTS.clientToServer["session:join"].ack,
  });
  const receivedAt = base.clock.now();
  if (!ack.ok) {
    return "message" in ack && ack.message !== undefined
      ? { ok: false, error: ack.error, message: ack.message }
      : { ok: false, error: ack.error };
  }
  if (ack.role !== "device") {
    return { ok: false, error: "invalidAck" };
  }
  return { ok: true, ack, sentAt, receivedAt };
}

/**
 * A first estimate of the offset to session time from the join round trip, so the session clock is
 * usable even if no `time:sync` succeeds.
 *
 * @param joined - The accepted join.
 * @returns The offset in milliseconds, 0 when it cannot be estimated.
 */
export function initialClockOffset(joined: DeviceJoinAccepted): number {
  const estimate = estimateClockOffset([
    {
      clientSentAt: joined.sentAt,
      clientReceivedAt: joined.receivedAt,
      sessionTimeMs: joined.ack.sessionTimeMs,
    },
  ]);
  return estimate ?? 0;
}
