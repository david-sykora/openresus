import type { SessionId } from "@openresus/protocol";

import { IsoTimestampSchema } from "../../storage/index.js";

import type { IsoTimestamp, SessionRepository } from "../../storage/index.js";

/** A session without activity for longer than this ends: 12 hours. */
export const IDLE_TIMEOUT_MS = 12 * 60 * 60 * 1000;

/** How often expiry runs: every 10 minutes. */
export const EXPIRY_INTERVAL_MS = 10 * 60 * 1000;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** The two points in time that separate sessions to keep from sessions to act on. */
export interface ExpiryCutoffs {
  /** Not ended sessions whose last activity is before this end now. */
  readonly idleBefore: IsoTimestamp;
  /** Ended sessions that ended before this are deleted with their devices and logs. */
  readonly purgeEndedBefore: IsoTimestamp;
}

/** The part of the session repository expiry uses. */
export type ExpiryStore = Pick<
  SessionRepository,
  "listExpired" | "purgeEndedBefore" | "updateStatus"
>;

/** What one expiry run did. */
export interface ExpiryResult {
  /** Number of sessions that were ended for inactivity. */
  readonly ended: number;
  /** Number of ended sessions that were deleted. */
  readonly purged: number;
}

function toTimestamp(epochMs: number): IsoTimestamp {
  return IsoTimestampSchema.parse(new Date(epochMs).toISOString());
}

/**
 * Decides which sessions expire at a given time (pure).
 *
 * A session that is not ended ends when its last activity is more than
 * {@link IDLE_TIMEOUT_MS} (12 h) old; an ended session is purged when it ended
 * more than `retentionDays` days ago. A session exactly on a limit is kept.
 *
 * @param nowEpochMs - Current wall clock time in milliseconds since the epoch.
 * @param retentionDays - Days ended sessions are kept (`SESSION_RETENTION_DAYS`), at least 1.
 * @returns The two cutoffs as stored timestamps.
 * @throws {RangeError} when a cutoff is not a representable date.
 */
export function computeExpiryCutoffs(nowEpochMs: number, retentionDays: number): ExpiryCutoffs {
  return {
    idleBefore: toTimestamp(nowEpochMs - IDLE_TIMEOUT_MS),
    purgeEndedBefore: toTimestamp(nowEpochMs - retentionDays * MS_PER_DAY),
  };
}

/**
 * Ends idle sessions, then purges ended sessions that are past retention.
 * A session that has just been ended is not purged in the same run unless the
 * retention is already over.
 *
 * @param store - Where the sessions are stored.
 * @param nowEpochMs - Current wall clock time in milliseconds since the epoch.
 * @param retentionDays - Days ended sessions are kept.
 * @param onEnded - Called with the id of each session right after it was ended (the gateway
 *   closes its connections).
 * @returns How many sessions were ended and purged.
 */
export function expireSessions(
  store: ExpiryStore,
  nowEpochMs: number,
  retentionDays: number,
  onEnded?: (sessionId: SessionId) => void,
): ExpiryResult {
  const cutoffs = computeExpiryCutoffs(nowEpochMs, retentionDays);
  const idle = store.listExpired(cutoffs.idleBefore);
  for (const session of idle) {
    store.updateStatus(session.id, "ended");
    onEnded?.(session.id);
  }
  const purged = store.purgeEndedBefore(cutoffs.purgeEndedBefore);
  return { ended: idle.length, purged };
}
