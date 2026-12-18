import type { Clock } from "@openresus/kernel";
import type { SessionId } from "@openresus/protocol";

import type { SessionRepository } from "../storage/index.js";

/**
 * Least time between two activity writes of one session: one minute. The idle expiry counts in
 * hours, so a minute does not matter there, while a write for every message cost the database a
 * synchronous write each.
 */
export const ACTIVITY_WRITE_INTERVAL_MS = 60_000;

/**
 * Records the activity of the sessions (`touch`, which the idle expiry reads) at most once per
 * {@link ACTIVITY_WRITE_INTERVAL_MS} for each session. Time comes from the injected clock.
 */
export class SessionActivity {
  private readonly writtenAtMs = new Map<SessionId, number>();

  /**
   * @param clock - Time source of the interval.
   * @param sessions - The repository that stores the activity.
   */
  constructor(
    private readonly clock: Clock,
    private readonly sessions: Pick<SessionRepository, "touch">,
  ) {}

  /**
   * Counts activity of a session; it is stored unless it was stored less than a minute ago.
   *
   * @param sessionId - The active session.
   */
  touch(sessionId: SessionId): void {
    const nowMs = this.clock.now();
    const writtenAtMs = this.writtenAtMs.get(sessionId);
    if (writtenAtMs !== undefined && nowMs - writtenAtMs < ACTIVITY_WRITE_INTERVAL_MS) {
      return;
    }
    this.sessions.touch(sessionId);
    this.writtenAtMs.set(sessionId, nowMs);
  }

  /**
   * Forgets a session that ended.
   *
   * @param sessionId - The session.
   */
  forget(sessionId: SessionId): void {
    this.writtenAtMs.delete(sessionId);
  }
}
