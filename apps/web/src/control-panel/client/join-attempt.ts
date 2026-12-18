import { estimateClockOffset } from "@openresus/protocol";
import type { InstructorJoinAck } from "@openresus/protocol";

/** One join of the instructor: when it was sent and answered, and the answer. */
export interface JoinAttempt {
  readonly sentAt: number;
  readonly receivedAt: number;
  readonly ack: InstructorJoinAck;
}

/**
 * The first estimate of the offset between the session clock and the local clock, from the time
 * the join answer carries.
 *
 * @param attempt - The join that was answered.
 * @returns The offset in milliseconds; 0 when it cannot be estimated.
 */
export function initialClockOffset(attempt: JoinAttempt): number {
  return (
    estimateClockOffset([
      {
        clientSentAt: attempt.sentAt,
        clientReceivedAt: attempt.receivedAt,
        sessionTimeMs: attempt.ack.sessionTimeMs,
      },
    ]) ?? 0
  );
}
