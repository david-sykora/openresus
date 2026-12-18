import { ScenarioIdSchema, SessionStatusSchema } from "@openresus/protocol";
import type { ScenarioId, SessionCode, SessionId, SessionStatus } from "@openresus/protocol";

import { DefaultSetupProfilesSchema } from "./default-setup-profiles.js";
import { StorageConflictError } from "./errors.js";
import { readRow, toJsonText, validateInput } from "./row-reader.js";
import {
  EMPTY_DEFAULTS_JSON,
  NewSessionSchema,
  SESSION_COLUMNS,
  SessionRowSchema,
  toSessionRecord,
} from "./session-record.js";
import { isUniqueViolation } from "./sqlite-errors.js";
import { IsoTimestampSchema } from "./timestamps.js";

import type { DefaultSetupProfiles } from "./default-setup-profiles.js";
import type { RepositoryDeps } from "./repository-deps.js";
import type { NewSession, SessionRecord } from "./session-record.js";
import type { IsoTimestamp } from "./timestamps.js";
import type { StatementSync } from "node:sqlite";

export type { NewSession, SessionRecord } from "./session-record.js";

const TABLE = "sessions";

/** Storage of sessions. */
export interface SessionRepository {
  /**
   * Creates an `idle` session; creation time and last activity are now.
   *
   * @param input - The new session.
   * @returns The stored session.
   * @throws {StorageValidationError} when `input` is not valid.
   * @throws {StorageConflictError} when the id or an active session's code is taken.
   */
  create(input: NewSession): SessionRecord;

  /**
   * @param id - Session id.
   * @returns The session, or `undefined` when there is none.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  findById(id: SessionId): SessionRecord | undefined;

  /**
   * Finds the session that currently owns a code (one that is not ended).
   *
   * @param code - Session code.
   * @returns The session, or `undefined` when no active session has the code.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  findActiveByCode(code: SessionCode): SessionRecord | undefined;

  /**
   * Sets the status. Ending sets `endedAt` to now (once); any other status
   * clears it. Which transitions are allowed is the caller's rule.
   *
   * @param id - Session id.
   * @param status - New status.
   * @returns The updated session, or `undefined` when there is none.
   * @throws {StorageValidationError} when `status` is not a status.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  updateStatus(id: SessionId, status: SessionStatus): SessionRecord | undefined;

  /**
   * Records activity: sets `lastActivityAt` to now.
   *
   * @param id - Session id.
   * @returns `true` when the session exists.
   */
  touch(id: SessionId): boolean;

  /**
   * Lists sessions that are not ended and had no activity since a cutoff, oldest first.
   *
   * @param lastActivityBefore - Cutoff; sessions with older activity are listed.
   * @returns The sessions.
   * @throws {StorageValidationError} when the cutoff is not a stored timestamp.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  listExpired(lastActivityBefore: IsoTimestamp): readonly SessionRecord[];

  /**
   * Deletes ended sessions that ended before a cutoff, with their devices
   * and events.
   *
   * @param endedBefore - Cutoff; sessions that ended earlier are deleted.
   * @returns The number of deleted sessions.
   * @throws {StorageValidationError} when the cutoff is not a stored timestamp.
   */
  purgeEndedBefore(endedBefore: IsoTimestamp): number;

  /**
   * Replaces the session default setup profile of each device model.
   *
   * @param id - Session id.
   * @param defaults - The new defaults; `{}` clears every model.
   * @returns The updated session, or `undefined` when there is none.
   * @throws {StorageValidationError} when `defaults` is not valid.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  setDefaultSetupProfiles(id: SessionId, defaults: DefaultSetupProfiles): SessionRecord | undefined;

  /**
   * Replaces the scenario of the session. The column is for listing only: the run record
   * is the source of truth for the scenario of a session.
   *
   * @param id - Session id.
   * @param scenarioId - The selected scenario, `null` for none.
   * @returns The updated session, or `undefined` when there is none.
   * @throws {StorageValidationError} when `scenarioId` is not a scenario id.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  setScenario(id: SessionId, scenarioId: ScenarioId | null): SessionRecord | undefined;

  /**
   * Finds the sessions that are not ended and whose instructor token has the given hash (SR-07).
   * The caller compares the token itself in constant time afterwards.
   *
   * @param tokenHash - The SHA-256 hash of an instructor token.
   * @returns The matching sessions, normally none or one.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  findActiveByTokenHash(tokenHash: string): readonly SessionRecord[];
}

/** {@link SessionRepository} on SQLite. */
export class SqliteSessionRepository implements SessionRepository {
  private readonly deps: RepositoryDeps;
  private readonly insert: StatementSync;
  private readonly selectById: StatementSync;
  private readonly selectActiveByCode: StatementSync;
  private readonly updateStatusStatement: StatementSync;
  private readonly setDefaultsStatement: StatementSync;
  private readonly setScenarioStatement: StatementSync;
  private readonly selectActiveByTokenHash: StatementSync;
  private readonly touchStatement: StatementSync;
  private readonly selectExpired: StatementSync;
  private readonly purge: StatementSync;

  /**
   * @param deps - Database, wall clock and logger.
   */
  constructor(deps: RepositoryDeps) {
    this.deps = deps;
    const { db } = deps;
    this.insert = db.prepare(
      `INSERT INTO sessions (${SESSION_COLUMNS})
       VALUES (?, ?, ?, 'idle', ?, ?, NULL, ?, ?, ?, ?) RETURNING ${SESSION_COLUMNS}`,
    );
    this.selectById = db.prepare(`SELECT ${SESSION_COLUMNS} FROM sessions WHERE id = ?`);
    this.selectActiveByCode = db.prepare(
      `SELECT ${SESSION_COLUMNS} FROM sessions WHERE code = ? AND status <> 'ended'`,
    );
    this.updateStatusStatement = db.prepare(
      `UPDATE sessions
       SET status = ?, ended_at = CASE WHEN ? = 'ended' THEN COALESCE(ended_at, ?) ELSE NULL END
       WHERE id = ? RETURNING ${SESSION_COLUMNS}`,
    );
    this.setDefaultsStatement = db.prepare(
      `UPDATE sessions SET default_setup_profiles = ? WHERE id = ? RETURNING ${SESSION_COLUMNS}`,
    );
    this.setScenarioStatement = db.prepare(
      `UPDATE sessions SET scenario_id = ? WHERE id = ? RETURNING ${SESSION_COLUMNS}`,
    );
    this.selectActiveByTokenHash = db.prepare(
      `SELECT ${SESSION_COLUMNS} FROM sessions WHERE instructor_token_hash = ? AND status <> 'ended'`,
    );
    this.touchStatement = db.prepare("UPDATE sessions SET last_activity_at = ? WHERE id = ?");
    this.selectExpired = db.prepare(
      `SELECT ${SESSION_COLUMNS} FROM sessions
       WHERE status <> 'ended' AND last_activity_at < ? ORDER BY last_activity_at, id`,
    );
    this.purge = db.prepare("DELETE FROM sessions WHERE status = 'ended' AND ended_at < ?");
  }

  create(input: NewSession): SessionRecord {
    const session = validateInput(NewSessionSchema, input, "new session");
    const now = this.deps.wallClock.nowIso();
    try {
      const row = this.insert.get(
        session.id,
        session.code,
        session.instructorTokenHash,
        now,
        now,
        session.seed,
        session.scenarioId,
        toJsonText(session.allowedDevices),
        EMPTY_DEFAULTS_JSON,
      );
      return this.toRecord(row);
    } catch (error: unknown) {
      // A taken id or code is reported as a conflict the caller can handle; anything else is rethrown.
      if (isUniqueViolation(error)) {
        throw new StorageConflictError(TABLE);
      }
      throw error;
    }
  }

  findById(id: SessionId): SessionRecord | undefined {
    return this.toOptionalRecord(this.selectById.get(id));
  }

  findActiveByCode(code: SessionCode): SessionRecord | undefined {
    return this.toOptionalRecord(this.selectActiveByCode.get(code));
  }

  updateStatus(id: SessionId, status: SessionStatus): SessionRecord | undefined {
    const valid = validateInput(SessionStatusSchema, status, "session status");
    const now = this.deps.wallClock.nowIso();
    return this.toOptionalRecord(this.updateStatusStatement.get(valid, valid, now, id));
  }

  setDefaultSetupProfiles(
    id: SessionId,
    defaults: DefaultSetupProfiles,
  ): SessionRecord | undefined {
    const valid = validateInput(DefaultSetupProfilesSchema, defaults, "session default profiles");
    return this.toOptionalRecord(this.setDefaultsStatement.get(toJsonText(valid), id));
  }

  setScenario(id: SessionId, scenarioId: ScenarioId | null): SessionRecord | undefined {
    const valid = validateInput(ScenarioIdSchema.nullable(), scenarioId, "session scenario");
    return this.toOptionalRecord(this.setScenarioStatement.get(valid, id));
  }

  findActiveByTokenHash(tokenHash: string): readonly SessionRecord[] {
    return this.selectActiveByTokenHash.all(tokenHash).map((row) => this.toRecord(row));
  }

  touch(id: SessionId): boolean {
    const result = this.touchStatement.run(this.deps.wallClock.nowIso(), id);
    return Number(result.changes) > 0;
  }

  listExpired(lastActivityBefore: IsoTimestamp): readonly SessionRecord[] {
    const cutoff = validateInput(IsoTimestampSchema, lastActivityBefore, "expiry cutoff");
    return this.selectExpired.all(cutoff).map((row) => this.toRecord(row));
  }

  purgeEndedBefore(endedBefore: IsoTimestamp): number {
    const cutoff = validateInput(IsoTimestampSchema, endedBefore, "purge cutoff");
    return Number(this.purge.run(cutoff).changes);
  }

  private toRecord(raw: unknown): SessionRecord {
    return toSessionRecord(readRow(SessionRowSchema, raw, TABLE, this.deps.logger));
  }

  private toOptionalRecord(raw: unknown): SessionRecord | undefined {
    return raw === undefined ? undefined : this.toRecord(raw);
  }
}
