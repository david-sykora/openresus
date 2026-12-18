import type { Clock } from "@openresus/kernel";
import { SOCKET_EVENTS, estimateClockOffset } from "@openresus/protocol";
import type { ClockSyncSample } from "@openresus/protocol";

import { requestWithAck } from "./ack-request.js";

import type { SessionLogger } from "./session-logger.js";
import type { SessionSocket } from "./session-socket.js";

/** Number of `time:sync` round trips of one synchronisation (docs/architecture/protocol.md: median of 5). */
export const SYNC_SAMPLE_COUNT = 5;

/** Time between two synchronisations, in milliseconds. */
export const SYNC_INTERVAL_MS = 60_000;

/** What {@link measureClockOffset} needs. */
export interface TimeSyncOptions {
  readonly socket: SessionSocket;
  /** The local clock the samples are measured with. */
  readonly clock: Clock;
  readonly logger: SessionLogger;
  /** Milliseconds to wait for one acknowledgement. */
  readonly ackTimeoutMs: number;
  /** Asked before each sample; the measurement stops when it answers `false` (the connection changed). */
  readonly shouldContinue: () => boolean;
}

/**
 * Measures the offset between the local clock and session time: takes
 * {@link SYNC_SAMPLE_COUNT} `time:sync` round trips one after another and
 * estimates the offset with `estimateClockOffset`.
 *
 * A round trip that fails (timeout, refusal, invalid or mismatching answer) is
 * logged and left out.
 *
 * @returns The offset in milliseconds (session time minus local time), or
 *   `undefined` when no sample succeeded or the measurement was stopped early
 *   without one.
 */
export async function measureClockOffset(options: TimeSyncOptions): Promise<number | undefined> {
  const samples: ClockSyncSample[] = [];
  for (let index = 0; index < SYNC_SAMPLE_COUNT && options.shouldContinue(); index += 1) {
    const clientSentAt = options.clock.now();
    const ack = await requestWithAck({
      socket: options.socket,
      clock: options.clock,
      logger: options.logger,
      timeoutMs: options.ackTimeoutMs,
      event: "time:sync",
      payload: { clientSentAt },
      ackSchema: SOCKET_EVENTS.clientToServer["time:sync"].ack,
    });
    const clientReceivedAt = options.clock.now();
    if (ack.ok && ack.clientSentAt === clientSentAt) {
      samples.push({ clientSentAt, clientReceivedAt, sessionTimeMs: ack.sessionTimeMs });
    } else {
      options.logger.warn("A time sync sample failed", { index });
    }
  }
  return estimateClockOffset(samples);
}
