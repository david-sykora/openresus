import { createFakeClock, createFakeWallClock } from "@openresus/kernel";
import type { FakeClock, WallClock } from "@openresus/kernel";
import {
  DeviceInstanceIdSchema,
  SESSION_CODE_ALPHABET,
  SessionCodeSchema,
  SessionIdSchema,
} from "@openresus/protocol";
import type { DeviceInstanceId, SessionCode, SessionId } from "@openresus/protocol";

import { readBundledMigrations } from "./bundled-migrations.js";
import { IN_MEMORY_PATH, openDatabase } from "./database.js";
import { migrate } from "./migrations.js";

import type { StorageLogContext, StorageLogger } from "./row-reader.js";
import type { DatabaseSync } from "node:sqlite";

/** One call of {@link StorageLogger.error} as a {@link RecordingLogger} stored it. */
export interface LogRecord {
  readonly context: StorageLogContext;
  readonly message: string;
}

/** A {@link StorageLogger} that keeps what it was given (tests only). */
export interface RecordingLogger extends StorageLogger {
  /** Every record, oldest first. */
  readonly records: readonly LogRecord[];
}

/**
 * Creates a logger that records instead of printing.
 *
 * @returns A fresh logger with no records.
 */
export function createRecordingLogger(): RecordingLogger {
  const records: LogRecord[] = [];
  return {
    records,
    error: (context: StorageLogContext, message: string): void => {
      records.push({ context, message });
    },
  };
}

/** Wall clock time at which every {@link createTestStorage} wall clock starts. */
export const TEST_START_ISO = "2026-10-11T16:14:00.000Z";

/** A migrated in-memory database with its injected time and logging (tests only). */
export interface TestStorage {
  /** The database, migrated to the newest schema. Tests close it. */
  readonly db: DatabaseSync;
  /** Fake clock behind {@link TestStorage.wallClock}; tests advance it. */
  readonly clock: FakeClock;
  /** Wall clock that starts at {@link TEST_START_ISO}. */
  readonly wallClock: WallClock;
  /** Logger that records corruption reports. */
  readonly logger: RecordingLogger;
}

/**
 * Opens an in-memory database, migrates it and creates the fake time and the
 * recording logger repositories need.
 *
 * @returns A fresh, independent storage fixture.
 */
export function createTestStorage(): TestStorage {
  const db = openDatabase(IN_MEMORY_PATH);
  const clock = createFakeClock(1000);
  const wallClock = createFakeWallClock(clock, Date.parse(TEST_START_ISO));
  migrate(db, readBundledMigrations(), wallClock);
  return { db, clock, wallClock, logger: createRecordingLogger() };
}

function numberedUuid(prefix: string, index: number): string {
  return `${prefix}-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

/**
 * A valid session id that depends only on `index`.
 *
 * @param index - Small non-negative integer.
 * @returns A session id.
 */
export function testSessionId(index: number): SessionId {
  return SessionIdSchema.parse(numberedUuid("00000001", index));
}

/**
 * A valid device instance id that depends only on `index`.
 *
 * @param index - Small non-negative integer.
 * @returns A device instance id.
 */
export function testDeviceInstanceId(index: number): DeviceInstanceId {
  return DeviceInstanceIdSchema.parse(numberedUuid("00000002", index));
}

/**
 * A valid session code that depends only on `index` (`AAAAA` plus one
 * character of the code alphabet).
 *
 * @param index - Integer from 0 to the length of the alphabet minus 1.
 * @returns A session code.
 */
export function testSessionCode(index: number): SessionCode {
  return SessionCodeSchema.parse(`AAAAA${SESSION_CODE_ALPHABET.charAt(index)}`);
}
