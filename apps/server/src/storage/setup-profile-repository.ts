import { z } from "zod";

import {
  DeviceIdSchema,
  SessionIdSchema,
  SetupProfileIdSchema,
  SetupProfileNameSchema,
} from "@openresus/protocol";
import type {
  AnySetupProfile,
  DeviceId,
  SessionId,
  SetupProfileId,
  SetupProfileName,
} from "@openresus/protocol";

import { StorageConflictError, StorageCorruptionError, StorageValidationError } from "./errors.js";
import { JsonValueSchema, jsonText, readRow, toJsonText, validateInput } from "./row-reader.js";
import { parseProfileContent } from "./setup-profile-content.js";
import { isUniqueViolation } from "./sqlite-errors.js";
import { IsoTimestampSchema } from "./timestamps.js";

import type { RepositoryDeps } from "./repository-deps.js";
import type { IsoTimestamp } from "./timestamps.js";
import type { StatementSync } from "node:sqlite";

const TABLE = "setup_profiles";

/** A custom setup profile as stored. Built-in profiles are not rows. */
export interface SetupProfileRecord {
  /** `custom-<uuid>`. */
  readonly id: SetupProfileId;
  /** The session in which it was made; no other session sees it. */
  readonly sessionId: SessionId;
  /** Device model the values belong to. */
  readonly deviceId: DeviceId;
  /** Instructor-given name, unique for the session and model ignoring case. */
  readonly name: SetupProfileName;
  /** The profile it was made from (a built-in or another custom one). */
  readonly baseProfileId: SetupProfileId;
  /** Values, validated with the schema of {@link SetupProfileRecord.deviceId}. */
  readonly profile: AnySetupProfile;
  /** When it was created. */
  readonly createdAt: IsoTimestamp;
  /** When it was last saved. */
  readonly updatedAt: IsoTimestamp;
}

/** A custom setup profile to store. */
export interface NewSetupProfile {
  readonly id: SetupProfileId;
  readonly sessionId: SessionId;
  readonly deviceId: DeviceId;
  readonly name: string;
  readonly baseProfileId: SetupProfileId;
  readonly profile: unknown;
}

/** Name and/or values to change on a custom setup profile. */
export interface SetupProfileChanges {
  readonly name?: string | undefined;
  readonly profile?: unknown;
}

/**
 * Storage of custom setup profiles. Each belongs to the session in which it was made: every method
 * takes the session and treats a profile of another session as missing.
 */
export interface SetupProfileRepository {
  /**
   * Stores a custom profile. Names are unique per session and device model, ignoring case.
   *
   * @param input - The profile.
   * @returns The stored profile.
   * @throws {StorageValidationError} when `input` is not valid.
   * @throws {StorageConflictError} when the id is taken, or the name for the session and model.
   */
  create(input: NewSetupProfile): SetupProfileRecord;

  /**
   * Changes the name and/or values of a custom profile.
   *
   * @param sessionId - The session that asks.
   * @param id - The profile.
   * @param changes - A new name, new values or both.
   * @returns The stored profile, or `undefined` when there is none.
   * @throws {StorageValidationError} when `changes` is not valid.
   * @throws {StorageConflictError} when the new name for the session and model is taken.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  update(
    sessionId: SessionId,
    id: SetupProfileId,
    changes: SetupProfileChanges,
  ): SetupProfileRecord | undefined;

  /**
   * Deletes a custom profile.
   *
   * @param sessionId - The session that asks.
   * @param id - The profile.
   * @returns `true` when a row was deleted.
   */
  delete(sessionId: SessionId, id: SetupProfileId): boolean;

  /**
   * @param sessionId - The session that asks.
   * @param id - The profile.
   * @returns The profile, or `undefined` when there is none.
   * @throws {StorageCorruptionError} when the stored row is corrupt.
   */
  findById(sessionId: SessionId, id: SetupProfileId): SetupProfileRecord | undefined;

  /**
   * Lists the custom profiles of a session and device model, by name.
   *
   * @param sessionId - The session that asks.
   * @param deviceId - The device model.
   * @returns The profiles; empty for an unknown model.
   * @throws {StorageCorruptionError} when a stored row is corrupt.
   */
  listByDevice(sessionId: SessionId, deviceId: DeviceId): readonly SetupProfileRecord[];
}

const NewSetupProfileSchema = z.strictObject({
  id: SetupProfileIdSchema,
  sessionId: SessionIdSchema,
  deviceId: DeviceIdSchema,
  name: SetupProfileNameSchema,
  baseProfileId: SetupProfileIdSchema,
  profile: JsonValueSchema,
});

const SetupProfileChangesSchema = z
  .strictObject({
    name: SetupProfileNameSchema.optional(),
    profile: JsonValueSchema.optional(),
  })
  .refine((changes) => changes.name !== undefined || changes.profile !== undefined, {
    message: "name or profile must be given",
  });

const SetupProfileRowSchema = z.strictObject({
  id: SetupProfileIdSchema,
  session_id: SessionIdSchema,
  device_id: DeviceIdSchema,
  name: SetupProfileNameSchema,
  base_profile_id: SetupProfileIdSchema,
  profile: jsonText(JsonValueSchema),
  created_at: IsoTimestampSchema,
  updated_at: IsoTimestampSchema,
});

type SetupProfileRow = z.infer<typeof SetupProfileRowSchema>;

const COLUMNS = "id, session_id, device_id, name, base_profile_id, profile, created_at, updated_at";

function profileOf(deviceId: DeviceId, profile: unknown, subject: string): AnySetupProfile {
  const content = parseProfileContent(deviceId, profile);
  if (!content.ok) {
    throw new StorageValidationError(subject, content.problems);
  }
  return content.profile;
}

function toSetupProfileRecord(
  row: SetupProfileRow,
  logger: RepositoryDeps["logger"],
): SetupProfileRecord {
  const content = parseProfileContent(row.device_id, row.profile);
  if (!content.ok) {
    logger.error({ table: TABLE, problems: content.problems }, "corrupt row in the database");
    throw new StorageCorruptionError(TABLE, content.problems);
  }
  return {
    id: row.id,
    sessionId: row.session_id,
    deviceId: row.device_id,
    name: row.name,
    baseProfileId: row.base_profile_id,
    profile: content.profile,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function asConflict(error: unknown): never {
  // A taken id or name is a conflict the caller can handle; anything else is rethrown.
  if (isUniqueViolation(error)) {
    throw new StorageConflictError(TABLE);
  }
  throw error;
}

/** {@link SetupProfileRepository} on SQLite. */
export class SqliteSetupProfileRepository implements SetupProfileRepository {
  private readonly deps: RepositoryDeps;
  private readonly insert: StatementSync;
  private readonly updateStatement: StatementSync;
  private readonly selectById: StatementSync;
  private readonly selectByDevice: StatementSync;
  private readonly deleteStatement: StatementSync;

  /**
   * @param deps - Database, wall clock and logger.
   */
  constructor(deps: RepositoryDeps) {
    this.deps = deps;
    const { db } = deps;
    this.insert = db.prepare(
      `INSERT INTO setup_profiles (${COLUMNS})
       VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING ${COLUMNS}`,
    );
    this.updateStatement = db.prepare(
      `UPDATE setup_profiles SET name = ?, profile = ?, updated_at = ?
       WHERE id = ? AND session_id = ? RETURNING ${COLUMNS}`,
    );
    this.selectById = db.prepare(
      `SELECT ${COLUMNS} FROM setup_profiles WHERE id = ? AND session_id = ?`,
    );
    this.selectByDevice = db.prepare(
      `SELECT ${COLUMNS} FROM setup_profiles WHERE session_id = ? AND device_id = ?
       ORDER BY name COLLATE NOCASE, id`,
    );
    this.deleteStatement = db.prepare("DELETE FROM setup_profiles WHERE id = ? AND session_id = ?");
  }

  create(input: NewSetupProfile): SetupProfileRecord {
    const parsed = validateInput(NewSetupProfileSchema, input, "setup profile");
    const profile = profileOf(parsed.deviceId, parsed.profile, "setup profile");
    const now = this.deps.wallClock.nowIso();
    try {
      const row = this.insert.get(
        parsed.id,
        parsed.sessionId,
        parsed.deviceId,
        parsed.name,
        parsed.baseProfileId,
        toJsonText(profile),
        now,
        now,
      );
      return this.toRecord(row);
    } catch (error: unknown) {
      asConflict(error);
    }
  }

  update(
    sessionId: SessionId,
    id: SetupProfileId,
    changes: SetupProfileChanges,
  ): SetupProfileRecord | undefined {
    const parsed = validateInput(SetupProfileChangesSchema, changes, "setup profile changes");
    const current = this.findById(sessionId, id);
    if (current === undefined) {
      return undefined;
    }
    const name = parsed.name ?? current.name;
    const profile =
      parsed.profile === undefined
        ? current.profile
        : profileOf(current.deviceId, parsed.profile, "setup profile");
    const now = this.deps.wallClock.nowIso();
    try {
      const row = this.updateStatement.get(name, toJsonText(profile), now, id, sessionId);
      return row === undefined ? undefined : this.toRecord(row);
    } catch (error: unknown) {
      asConflict(error);
    }
  }

  delete(sessionId: SessionId, id: SetupProfileId): boolean {
    return Number(this.deleteStatement.run(id, sessionId).changes) > 0;
  }

  findById(sessionId: SessionId, id: SetupProfileId): SetupProfileRecord | undefined {
    const row = this.selectById.get(id, sessionId);
    return row === undefined ? undefined : this.toRecord(row);
  }

  listByDevice(sessionId: SessionId, deviceId: DeviceId): readonly SetupProfileRecord[] {
    return this.selectByDevice.all(sessionId, deviceId).map((row) => this.toRecord(row));
  }

  private toRecord(raw: unknown): SetupProfileRecord {
    return toSetupProfileRecord(
      readRow(SetupProfileRowSchema, raw, TABLE, this.deps.logger),
      this.deps.logger,
    );
  }
}
