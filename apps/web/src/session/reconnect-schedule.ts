import type { Clock, TimerHandle } from "@openresus/kernel";
import type { ErrorCode } from "@openresus/protocol";

import type { JoinErrorCode } from "./session-types.js";

/**
 * Wait before the client connects again after the server closed the connection without ending the
 * training or removing the device, as it does when it shuts down for a restart, in milliseconds.
 */
export const RECONNECT_AFTER_SERVER_CLOSE_MS = 1000;

/** Wait before the first new attempt after a join again was refused for a while, in milliseconds. */
export const REJOIN_RETRY_BASE_MS = 2000;

/** The longest wait between two attempts to join again, in milliseconds. */
export const REJOIN_RETRY_MAX_MS = 30_000;

/**
 * Refusals of a join again that pass by themselves: the join limit of the address (a whole room
 * joins again after a network failure), a failure of the server and no answer in time.
 */
const PASSING_REJOIN_ERRORS: ReadonlySet<JoinErrorCode> = new Set<ErrorCode | "timeout">([
  "rateLimited",
  "internal",
  "timeout",
]);

/**
 * Whether a refused join again passes by itself, so the client waits and tries again.
 *
 * @param error - The reason of the refusal.
 */
export function isPassingRejoinError(error: JoinErrorCode): boolean {
  return PASSING_REJOIN_ERRORS.has(error);
}

/**
 * The connection attempts a session client starts itself: one pending wait at a time, on the
 * injected clock, and a doubling wait after refused joins again. An attempt that is due after the
 * client closed is not made.
 */
export class ReconnectSchedule {
  private timer: TimerHandle | undefined;
  private refused = 0;

  /**
   * @param clock - Runs the waits.
   * @param connect - Starts a connection attempt.
   * @param isClosed - Whether the client has closed for good.
   */
  constructor(
    private readonly clock: Clock,
    private readonly connect: () => void,
    private readonly isClosed: () => boolean,
  ) {}

  /** The server closed the connection without ending the training: connect again soon. */
  afterServerClose(): void {
    this.later(RECONNECT_AFTER_SERVER_CLOSE_MS);
  }

  /**
   * A join again was refused for a reason that passes: connect again after
   * {@link REJOIN_RETRY_BASE_MS}, then twice as long each time, at most {@link REJOIN_RETRY_MAX_MS}.
   */
  afterRefusal(): void {
    this.later(Math.min(REJOIN_RETRY_MAX_MS, REJOIN_RETRY_BASE_MS * 2 ** this.refused));
    this.refused += 1;
  }

  /** A join succeeded: the next refusal waits the shortest time again. */
  joined(): void {
    this.refused = 0;
  }

  /** Drops a pending wait. */
  cancel(): void {
    if (this.timer !== undefined) {
      this.clock.clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  private later(delayMs: number): void {
    this.cancel();
    this.timer = this.clock.setTimeout(() => {
      this.timer = undefined;
      if (!this.isClosed()) {
        this.connect();
      }
    }, delayMs);
  }
}
