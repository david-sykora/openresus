import type { Clock, WallClock } from "@openresus/kernel";
import type { SessionId } from "@openresus/protocol";

import { EXPIRY_INTERVAL_MS, expireSessions } from "./session-expiry.js";

import type { ExpiryResult, ExpiryStore } from "./session-expiry.js";

/** Logger the scheduler needs; a pino logger satisfies it. */
export interface ExpiryLogger {
  /**
   * Reports a run that ended or purged sessions.
   *
   * @param context - What the run did (counts only).
   * @param message - Fixed message text.
   */
  info(context: ExpiryResult, message: string): void;

  /**
   * Reports a run that failed; the next run tries again.
   *
   * @param context - The error.
   * @param message - Fixed message text.
   */
  error(context: ExpiryFailure, message: string): void;
}

/** What is logged when a run fails. */
export interface ExpiryFailure {
  /** The error that stopped the run. */
  readonly err: unknown;
}

/** What {@link startExpiryScheduler} needs. */
export interface ExpirySchedulerOptions {
  /** Time source of the interval timer. */
  readonly clock: Clock;
  /** Source of the current date and time for the cutoffs. */
  readonly wallClock: WallClock;
  /** Where the sessions are stored. */
  readonly sessions: ExpiryStore;
  /** Days ended sessions are kept (`SESSION_RETENTION_DAYS`). */
  readonly retentionDays: number;
  /** Receives run reports. */
  readonly logger: ExpiryLogger;
  /** Called with the id of every session the run ended (the gateway closes its connections). */
  readonly onSessionEnded?: (sessionId: SessionId) => void;
}

/** A running scheduler. */
export interface ExpiryScheduler {
  /** Stops the timer. Safe to call more than once. */
  stop(): void;
}

/**
 * Runs session expiry every {@link EXPIRY_INTERVAL_MS} (10 min) on the
 * injected clock. The first run is one interval after the start. A run that
 * fails is logged and does not stop the scheduler.
 *
 * @param options - Clocks, store, retention and logger.
 * @returns A handle that stops the scheduler.
 */
export function startExpiryScheduler(options: ExpirySchedulerOptions): ExpiryScheduler {
  const run = (): void => {
    try {
      const result = expireSessions(
        options.sessions,
        options.wallClock.nowEpochMs(),
        options.retentionDays,
        options.onSessionEnded,
      );
      if (result.ended > 0 || result.purged > 0) {
        options.logger.info(result, "expired sessions");
      }
    } catch (error: unknown) {
      // A failing run must not take the server down; log it and try again at the next interval.
      options.logger.error({ err: error }, "session expiry failed");
    }
  };
  const handle = options.clock.setInterval(run, EXPIRY_INTERVAL_MS);
  return {
    stop: (): void => {
      options.clock.clearInterval(handle);
    },
  };
}
