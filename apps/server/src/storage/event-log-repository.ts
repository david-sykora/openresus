import { z } from "zod";

import {
  DeviceInstanceIdSchema,
  EventLogEntrySchema,
  EventSourceSchema,
} from "@openresus/protocol";
import type { EventLogEntry, EventLogEntryType, SessionId } from "@openresus/protocol";

import { runInTransaction } from "./database.js";
import { StorageReferenceError } from "./errors.js";
import { JsonValueSchema, jsonText, readRow, toJsonText, validateInput } from "./row-reader.js";
import { isForeignKeyViolation } from "./sqlite-errors.js";

import type { RepositoryDeps } from "./repository-deps.js";
import type { StatementSync } from "node:sqlite";

const TABLE = "event_log";

/** Entries a page of the log has when the caller names no limit. */
export const DEFAULT_EVENT_PAGE_SIZE = 100;

/** Most entries a page of the log can have. */
export const MAX_EVENT_PAGE_SIZE = 500;

/** {@link EventLogEntry} without its sequence number, which storage assigns (per union member). */
export type NewEventLogEntry = EventLogEntry extends infer TEntry
  ? TEntry extends EventLogEntry
    ? Omit<TEntry, "seq">
    : never
  : never;

/** Which entries of a session's log to read. */
export interface EventPage {
  /** Read entries after this sequence number (exclusive). Defaults to 0: from the start. */
  readonly afterSeq?: number | undefined;
  /** Read at most this many entries, 1 to {@link MAX_EVENT_PAGE_SIZE}. Defaults to {@link DEFAULT_EVENT_PAGE_SIZE}. */
  readonly limit?: number | undefined;
}

/** Storage of the event log of sessions. */
export interface EventLogRepository {
  /**
   * Appends an entry to the log of a session. The entry gets the next
   * sequence number of that session: 1 for the first entry, then 2, 3 ...
   * without gaps.
   *
   * @param sessionId - The session.
   * @param entry - The entry without `seq`; its payload must fit its `type`.
   * @returns The stored entry with its `seq`.
   * @throws {StorageValidationError} when the entry is not a valid log entry.
   * @throws {StorageReferenceError} when the session does not exist.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  append(sessionId: SessionId, entry: NewEventLogEntry): EventLogEntry;

  /**
   * Reads a page of a session's log in `seq` order. The next page starts
   * after the `seq` of the last entry returned.
   *
   * @param sessionId - The session.
   * @param page - Where to start and how many entries to read.
   * @returns The entries; empty past the end and for an unknown session.
   * @throws {StorageValidationError} when `page` is not valid.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  listBySession(sessionId: SessionId, page?: EventPage): readonly EventLogEntry[];

  /**
   * Reads the largest session time in a session's log, which the session's
   * clock must never fall behind (monotonic across restarts).
   *
   * @param sessionId - The session.
   * @returns The largest `sessionTimeMs` of the log; 0 for an empty log and for an unknown session.
   * @throws {StorageCorruptionError} when the stored value is corrupt.
   */
  latestSessionTimeMs(sessionId: SessionId): number;

  /**
   * Reads the sequence number of the last entry of a session's log.
   *
   * @param sessionId - The session.
   * @returns The largest `seq`; 0 for an empty log and for an unknown session.
   * @throws {StorageCorruptionError} when the stored value is corrupt.
   */
  latestSeq(sessionId: SessionId): number;

  /**
   * Reads the newest `startRun`, `restartCycle` and `endRun` entry of a
   * session's log: what the run of the session is rebuilt from after a restart.
   *
   * @param sessionId - The session.
   * @returns At most one entry per type, in `seq` order; empty when the run commands were never used.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  latestRunEntries(sessionId: SessionId): readonly EventLogEntry[];

  /**
   * Reads every `runPaused` and `runResumed` entry of a session's log: with `latestRunEntries`, what
   * the paused time of the run is rebuilt from after a restart (RP-08).
   *
   * @param sessionId - The session.
   * @returns The entries in `seq` order; empty when the run was never paused.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  pauseEntries(sessionId: SessionId): readonly EventLogEntry[];

  /**
   * Reads the newest entry of one type in a session's log.
   *
   * @param sessionId - The session.
   * @param type - The entry type.
   * @returns The entry with the largest `seq` of that type; `undefined` when there is none.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  latestEntryOfType(sessionId: SessionId, type: EventLogEntryType): EventLogEntry | undefined;

  /**
   * Reads the newest `scenarioImported` entry of a session's log that holds a scenario (SI-09).
   *
   * @param sessionId - The session.
   * @param scenarioId - The id of the imported scenario (`import-1a2b3c4d`).
   * @returns The entry with the largest `seq`; `undefined` when the session never imported it.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  latestScenarioImport(sessionId: SessionId, scenarioId: string): EventLogEntry | undefined;

  /**
   * Reads every `scenarioImported` entry of a session's log (SI-11).
   *
   * @param sessionId - The session.
   * @returns The entries in `seq` order; empty when nothing was imported.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  scenarioImports(sessionId: SessionId): readonly EventLogEntry[];

  /**
   * Reads one entry of a session's log.
   *
   * @param sessionId - The session.
   * @param seq - The sequence number.
   * @returns The entry; `undefined` when the session has no entry with that `seq`.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  findBySeq(sessionId: SessionId, seq: number): EventLogEntry | undefined;

  /**
   * Tells whether a `retractEvent` entry in a session's log names an entry.
   *
   * @param sessionId - The session.
   * @param targetSeq - The `seq` of the entry that may have been taken back.
   * @returns `true` when a `retractEvent` with that `targetSeq` is logged.
   * @throws {StorageCorruptionError} when the stored value is corrupt.
   */
  isRetracted(sessionId: SessionId, targetSeq: number): boolean;

  /**
   * Counts the `amendEvent` and `annotateEvent` entries in a session's log that name an entry.
   *
   * @param sessionId - The session.
   * @param targetSeq - The `seq` of the corrected entry.
   * @returns The number of amendments and comments of that entry.
   * @throws {StorageCorruptionError} when the stored value is corrupt.
   */
  countCorrections(sessionId: SessionId, targetSeq: number): number;
}

const EventPageSchema = z.strictObject({
  afterSeq: z.int().nonnegative().optional(),
  limit: z.int().min(1).max(MAX_EVENT_PAGE_SIZE).optional(),
});

const NextSeqRowSchema = z.strictObject({ next: z.int().positive() });

const LatestTimeRowSchema = z.strictObject({ latest: z.int().nonnegative() });

const LatestSeqRowSchema = z.strictObject({ latest: z.int().nonnegative() });

const RetractedRowSchema = z.strictObject({ retracted: z.union([z.literal(0), z.literal(1)]) });

const CorrectionCountRowSchema = z.strictObject({ corrections: z.int().nonnegative() });

const RUN_ENTRY_TYPES = ["startRun", "restartCycle", "endRun"] as const;

const EventLogRowSchema = z.strictObject({
  seq: z.int().nonnegative(),
  session_time_ms: z.int().nonnegative(),
  source: EventSourceSchema,
  type: z.string(),
  device_instance_id: DeviceInstanceIdSchema.nullable(),
  payload: jsonText(JsonValueSchema),
});

type EventLogRow = z.infer<typeof EventLogRowSchema>;

const COLUMNS = "seq, session_time_ms, source, type, device_instance_id, payload";

/**
 * The only place where a row becomes an entry. It builds the candidate that
 * `EventLogEntrySchema` then checks, which ties the payload to the type.
 */
function toCandidateEntry(row: EventLogRow): Readonly<Record<string, unknown>> {
  return {
    seq: row.seq,
    sessionTimeMs: row.session_time_ms,
    source: row.source,
    type: row.type,
    ...(row.device_instance_id === null ? {} : { deviceInstanceId: row.device_instance_id }),
    payload: row.payload,
  };
}

/** {@link EventLogRepository} on SQLite. */
export class SqliteEventLogRepository implements EventLogRepository {
  private readonly deps: RepositoryDeps;
  private readonly selectNextSeq: StatementSync;
  private readonly insert: StatementSync;
  private readonly selectPage: StatementSync;
  private readonly selectLatestTime: StatementSync;
  private readonly selectLatestSeq: StatementSync;
  private readonly selectRunEntries: StatementSync;
  private readonly selectPauseEntries: StatementSync;
  private readonly selectLatestOfType: StatementSync;
  private readonly selectLatestImport: StatementSync;
  private readonly selectImports: StatementSync;
  private readonly selectBySeq: StatementSync;
  private readonly selectRetracted: StatementSync;
  private readonly selectCorrectionCount: StatementSync;

  /**
   * @param deps - Database, wall clock and logger.
   */
  constructor(deps: RepositoryDeps) {
    this.deps = deps;
    const { db } = deps;
    this.selectNextSeq = db.prepare(
      "SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM event_log WHERE session_id = ?",
    );
    this.insert = db.prepare(
      `INSERT INTO event_log (session_id, ${COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?)
       RETURNING ${COLUMNS}`,
    );
    this.selectPage = db.prepare(
      `SELECT ${COLUMNS} FROM event_log WHERE session_id = ? AND seq > ? ORDER BY seq LIMIT ?`,
    );
    this.selectLatestTime = db.prepare(
      "SELECT COALESCE(MAX(session_time_ms), 0) AS latest FROM event_log WHERE session_id = ?",
    );
    this.selectLatestSeq = db.prepare(
      "SELECT COALESCE(MAX(seq), 0) AS latest FROM event_log WHERE session_id = ?",
    );
    this.selectRunEntries = db.prepare(
      `SELECT ${COLUMNS} FROM event_log
       WHERE session_id = ? AND seq IN (
         SELECT MAX(seq) FROM event_log
         WHERE session_id = ? AND type IN (${RUN_ENTRY_TYPES.map((type) => `'${type}'`).join(", ")})
         GROUP BY type)
       ORDER BY seq`,
    );
    this.selectPauseEntries = db.prepare(
      `SELECT ${COLUMNS} FROM event_log
       WHERE session_id = ? AND type IN ('runPaused', 'runResumed') ORDER BY seq`,
    );
    this.selectLatestOfType = db.prepare(
      `SELECT ${COLUMNS} FROM event_log WHERE session_id = ? AND type = ? ORDER BY seq DESC LIMIT 1`,
    );
    this.selectLatestImport = db.prepare(
      `SELECT ${COLUMNS} FROM event_log
       WHERE session_id = ? AND type = 'scenarioImported' AND json_extract(payload, '$.scenarioId') = ?
       ORDER BY seq DESC LIMIT 1`,
    );
    this.selectImports = db.prepare(
      `SELECT ${COLUMNS} FROM event_log WHERE session_id = ? AND type = 'scenarioImported' ORDER BY seq`,
    );
    this.selectBySeq = db.prepare(
      `SELECT ${COLUMNS} FROM event_log WHERE session_id = ? AND seq = ?`,
    );
    this.selectRetracted = db.prepare(
      `SELECT EXISTS (
         SELECT 1 FROM event_log
         WHERE session_id = ? AND type = 'retractEvent' AND json_extract(payload, '$.targetSeq') = ?
       ) AS retracted`,
    );
    this.selectCorrectionCount = db.prepare(
      `SELECT COUNT(*) AS corrections FROM event_log
       WHERE session_id = ? AND type IN ('amendEvent', 'annotateEvent')
         AND json_extract(payload, '$.targetSeq') = ?`,
    );
  }

  append(sessionId: SessionId, entry: NewEventLogEntry): EventLogEntry {
    try {
      return runInTransaction(this.deps.db, () => {
        const seq = this.readNextSeq(sessionId);
        const valid = validateInput(EventLogEntrySchema, { ...entry, seq }, "event log entry");
        const row = this.insert.get(
          sessionId,
          valid.seq,
          valid.sessionTimeMs,
          valid.source,
          valid.type,
          valid.deviceInstanceId ?? null,
          toJsonText(valid.payload),
        );
        return this.toEntry(row);
      });
    } catch (error: unknown) {
      // A missing session is reported as a reference error the caller can handle; anything else is rethrown.
      if (isForeignKeyViolation(error)) {
        throw new StorageReferenceError(TABLE);
      }
      throw error;
    }
  }

  listBySession(sessionId: SessionId, page: EventPage = {}): readonly EventLogEntry[] {
    const valid = validateInput(EventPageSchema, page, "event page");
    return this.selectPage
      .all(sessionId, valid.afterSeq ?? 0, valid.limit ?? DEFAULT_EVENT_PAGE_SIZE)
      .map((row) => this.toEntry(row));
  }

  latestSessionTimeMs(sessionId: SessionId): number {
    const row = readRow(
      LatestTimeRowSchema,
      this.selectLatestTime.get(sessionId),
      TABLE,
      this.deps.logger,
    );
    return row.latest;
  }

  latestSeq(sessionId: SessionId): number {
    const row = readRow(
      LatestSeqRowSchema,
      this.selectLatestSeq.get(sessionId),
      TABLE,
      this.deps.logger,
    );
    return row.latest;
  }

  latestRunEntries(sessionId: SessionId): readonly EventLogEntry[] {
    return this.selectRunEntries.all(sessionId, sessionId).map((row) => this.toEntry(row));
  }

  pauseEntries(sessionId: SessionId): readonly EventLogEntry[] {
    return this.selectPauseEntries.all(sessionId).map((row) => this.toEntry(row));
  }

  latestEntryOfType(sessionId: SessionId, type: EventLogEntryType): EventLogEntry | undefined {
    const row = this.selectLatestOfType.get(sessionId, type);
    return row === undefined ? undefined : this.toEntry(row);
  }

  latestScenarioImport(sessionId: SessionId, scenarioId: string): EventLogEntry | undefined {
    const row = this.selectLatestImport.get(sessionId, scenarioId);
    return row === undefined ? undefined : this.toEntry(row);
  }

  scenarioImports(sessionId: SessionId): readonly EventLogEntry[] {
    return this.selectImports.all(sessionId).map((row) => this.toEntry(row));
  }

  findBySeq(sessionId: SessionId, seq: number): EventLogEntry | undefined {
    const row = this.selectBySeq.get(sessionId, seq);
    return row === undefined ? undefined : this.toEntry(row);
  }

  isRetracted(sessionId: SessionId, targetSeq: number): boolean {
    const row = readRow(
      RetractedRowSchema,
      this.selectRetracted.get(sessionId, targetSeq),
      TABLE,
      this.deps.logger,
    );
    return row.retracted === 1;
  }

  countCorrections(sessionId: SessionId, targetSeq: number): number {
    const row = readRow(
      CorrectionCountRowSchema,
      this.selectCorrectionCount.get(sessionId, targetSeq),
      TABLE,
      this.deps.logger,
    );
    return row.corrections;
  }

  private readNextSeq(sessionId: SessionId): number {
    const row = readRow(
      NextSeqRowSchema,
      this.selectNextSeq.get(sessionId),
      TABLE,
      this.deps.logger,
    );
    return row.next;
  }

  private toEntry(raw: unknown): EventLogEntry {
    const row = readRow(EventLogRowSchema, raw, TABLE, this.deps.logger);
    return readRow(EventLogEntrySchema, toCandidateEntry(row), TABLE, this.deps.logger);
  }
}
