import { z } from "zod";

import {
  DeviceIdSchema,
  DeviceInstanceIdSchema,
  DeviceLabelSchema,
  SessionIdSchema,
  SetupProfileSnapshotSchema,
} from "@openresus/protocol";
import type { DeviceInstanceId, SessionId, SetupProfileSnapshot } from "@openresus/protocol";

import { StorageReferenceError } from "./errors.js";
import { jsonText, readRow, toJsonText, validateInput } from "./row-reader.js";
import { snapshotForWrite, snapshotFromStored } from "./session-device-setup-profile.js";
import { isForeignKeyViolation } from "./sqlite-errors.js";
import { IsoTimestampSchema } from "./timestamps.js";

import type { RepositoryDeps } from "./repository-deps.js";
import type {
  NewSessionDevice,
  SessionDeviceRecord,
  SessionDeviceRepository,
} from "./session-device-types.js";
import type { StatementSync } from "node:sqlite";

export type {
  NewSessionDevice,
  SessionDeviceRecord,
  SessionDeviceRepository,
} from "./session-device-types.js";

const TABLE = "session_devices";

const NewSessionDeviceSchema = z.strictObject({
  sessionId: SessionIdSchema,
  deviceInstanceId: DeviceInstanceIdSchema,
  deviceId: DeviceIdSchema,
  setupProfile: SetupProfileSnapshotSchema.nullable(),
  connected: z.boolean(),
});

const SessionDeviceRowSchema = z.strictObject({
  session_id: SessionIdSchema,
  device_instance_id: DeviceInstanceIdSchema,
  device_id: DeviceIdSchema,
  setup_profile: jsonText(SetupProfileSnapshotSchema).nullable(),
  connected: z.union([z.literal(0), z.literal(1)]),
  label: DeviceLabelSchema.nullable(),
  removed_at: IsoTimestampSchema.nullable(),
});

type SessionDeviceRow = z.infer<typeof SessionDeviceRowSchema>;

const COLUMNS =
  "session_id, device_instance_id, device_id, setup_profile, connected, label, removed_at";

/** The only place where a session device row becomes a {@link SessionDeviceRecord}. */
function toSessionDeviceRecord(
  row: SessionDeviceRow,
  logger: RepositoryDeps["logger"],
): SessionDeviceRecord {
  return {
    sessionId: row.session_id,
    deviceInstanceId: row.device_instance_id,
    deviceId: row.device_id,
    setupProfile: snapshotFromStored(row.device_id, row.setup_profile, logger),
    connected: row.connected === 1,
    label: row.label,
    removedAt: row.removed_at,
  };
}

/** {@link SessionDeviceRepository} on SQLite. */
export class SqliteSessionDeviceRepository implements SessionDeviceRepository {
  private readonly deps: RepositoryDeps;
  private readonly upsertStatement: StatementSync;
  private readonly setConnectedStatement: StatementSync;
  private readonly selectBySession: StatementSync;
  private readonly selectOne: StatementSync;
  private readonly setLabelStatement: StatementSync;
  private readonly setSetupProfileStatement: StatementSync;
  private readonly markRemovedStatement: StatementSync;

  /**
   * @param deps - Database, wall clock and logger.
   */
  constructor(deps: RepositoryDeps) {
    this.deps = deps;
    const { db } = deps;
    this.upsertStatement = db.prepare(
      `INSERT INTO session_devices (session_id, device_instance_id, device_id, setup_profile, connected)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (session_id, device_instance_id) DO UPDATE SET
         device_id = excluded.device_id,
         setup_profile = excluded.setup_profile,
         connected = excluded.connected
       RETURNING ${COLUMNS}`,
    );
    this.setConnectedStatement = db.prepare(
      "UPDATE session_devices SET connected = ? WHERE session_id = ? AND device_instance_id = ?",
    );
    this.selectBySession = db.prepare(
      `SELECT ${COLUMNS} FROM session_devices
       WHERE session_id = ? AND removed_at IS NULL ORDER BY rowid`,
    );
    this.selectOne = db.prepare(
      `SELECT ${COLUMNS} FROM session_devices WHERE session_id = ? AND device_instance_id = ?`,
    );
    this.setLabelStatement = db.prepare(
      `UPDATE session_devices SET label = ?
       WHERE session_id = ? AND device_instance_id = ? AND removed_at IS NULL
       RETURNING ${COLUMNS}`,
    );
    this.setSetupProfileStatement = db.prepare(
      `UPDATE session_devices SET setup_profile = ?
       WHERE session_id = ? AND device_instance_id = ? AND removed_at IS NULL
       RETURNING ${COLUMNS}`,
    );
    this.markRemovedStatement = db.prepare(
      `UPDATE session_devices SET removed_at = ?, connected = 0
       WHERE session_id = ? AND device_instance_id = ? AND removed_at IS NULL`,
    );
  }

  upsert(input: NewSessionDevice): SessionDeviceRecord {
    const device = validateInput(NewSessionDeviceSchema, input, "session device");
    const setupProfile = snapshotForWrite(device.deviceId, device.setupProfile);
    try {
      const row = this.upsertStatement.get(
        device.sessionId,
        device.deviceInstanceId,
        device.deviceId,
        setupProfile === null ? null : toJsonText(setupProfile),
        device.connected ? 1 : 0,
      );
      return this.toRecord(row);
    } catch (error: unknown) {
      // A missing session is reported as a reference error the caller can handle; anything else is rethrown.
      if (isForeignKeyViolation(error)) {
        throw new StorageReferenceError(TABLE);
      }
      throw error;
    }
  }

  setConnected(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
    connected: boolean,
  ): boolean {
    const result = this.setConnectedStatement.run(connected ? 1 : 0, sessionId, deviceInstanceId);
    return Number(result.changes) > 0;
  }

  listBySession(sessionId: SessionId): readonly SessionDeviceRecord[] {
    return this.selectBySession.all(sessionId).map((row) => this.toRecord(row));
  }

  findByInstance(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
  ): SessionDeviceRecord | undefined {
    const row = this.selectOne.get(sessionId, deviceInstanceId);
    return row === undefined ? undefined : this.toRecord(row);
  }

  setLabel(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
    label: string,
  ): SessionDeviceRecord | undefined {
    const valid = validateInput(DeviceLabelSchema, label, "device label");
    const row = this.setLabelStatement.get(valid, sessionId, deviceInstanceId);
    return row === undefined ? undefined : this.toRecord(row);
  }

  markRemoved(sessionId: SessionId, deviceInstanceId: DeviceInstanceId): boolean {
    const result = this.markRemovedStatement.run(
      this.deps.wallClock.nowIso(),
      sessionId,
      deviceInstanceId,
    );
    return Number(result.changes) > 0;
  }

  setSetupProfile(
    sessionId: SessionId,
    deviceInstanceId: DeviceInstanceId,
    snapshot: SetupProfileSnapshot,
  ): SessionDeviceRecord | undefined {
    const current = this.findByInstance(sessionId, deviceInstanceId);
    if (current?.removedAt !== null) {
      return undefined;
    }
    const stored = snapshotForWrite(current.deviceId, snapshot);
    if (stored === null) {
      return undefined;
    }
    const row = this.setSetupProfileStatement.get(toJsonText(stored), sessionId, deviceInstanceId);
    return row === undefined ? undefined : this.toRecord(row);
  }

  private toRecord(raw: unknown): SessionDeviceRecord {
    return toSessionDeviceRecord(
      readRow(SessionDeviceRowSchema, raw, TABLE, this.deps.logger),
      this.deps.logger,
    );
  }
}
