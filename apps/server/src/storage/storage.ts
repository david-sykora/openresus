import type { WallClock } from "@openresus/kernel";

import { readBundledMigrations } from "./bundled-migrations.js";
import { openDatabase, runInTransaction } from "./database.js";
import { SqliteEventLogRepository } from "./event-log-repository.js";
import { migrate } from "./migrations.js";
import { SqliteSessionDeviceRepository } from "./session-device-repository.js";
import { SqliteSessionRepository } from "./session-repository.js";
import { SqliteSetupProfileRepository } from "./setup-profile-repository.js";

import type { EventLogRepository } from "./event-log-repository.js";
import type { StorageLogger } from "./row-reader.js";
import type { SessionDeviceRepository } from "./session-device-repository.js";
import type { SessionRepository } from "./session-repository.js";
import type { SetupProfileRepository } from "./setup-profile-repository.js";

/** What {@link openStorage} needs. */
export interface StorageOptions {
  /** File path of the database (`OPENRESUS_DB_PATH`), or `:memory:`. */
  readonly databasePath: string;
  /** Source of the timestamps of stored records. */
  readonly wallClock: WallClock;
  /** Receives reports of corrupt rows. */
  readonly logger: StorageLogger;
}

/** The open database and its repositories. */
export interface Storage {
  /** Sessions. */
  readonly sessions: SessionRepository;
  /** Devices of sessions. */
  readonly sessionDevices: SessionDeviceRepository;
  /** Event logs of sessions. */
  readonly eventLog: EventLogRepository;
  /** Custom setup profiles; each belongs to the session in which it was made. */
  readonly setupProfiles: SetupProfileRepository;
  /**
   * Runs `work` in one transaction over all repositories: committed when it
   * returns, rolled back when it throws (the error is rethrown). Inside an
   * open transaction `work` joins it.
   *
   * @param work - Synchronous work that reads and writes through the repositories.
   * @returns What `work` returns.
   */
  transaction<TResult>(work: () => TResult): TResult;
  /** Closes the database. Safe to call more than once. */
  close(): void;
}

/**
 * Opens the database, brings its schema up to date and creates the
 * repositories. Call it once at start-up; it fails fast, before the server
 * listens, when the database cannot be used.
 *
 * @param options - Database path, wall clock and logger.
 * @returns The repositories and a `close` function.
 * @throws {MigrationError} `SCHEMA_TOO_NEW` when the database was migrated by
 *   a newer server, `MIGRATION_FAILED` when a migration fails.
 * @throws {Error} when the database file cannot be opened.
 */
export function openStorage(options: StorageOptions): Storage {
  const db = openDatabase(options.databasePath);
  try {
    migrate(db, readBundledMigrations(), options.wallClock);
  } catch (error: unknown) {
    // The database is not usable: release the file and let the caller see why.
    db.close();
    throw error;
  }
  const deps = { db, wallClock: options.wallClock, logger: options.logger };
  return {
    sessions: new SqliteSessionRepository(deps),
    sessionDevices: new SqliteSessionDeviceRepository(deps),
    eventLog: new SqliteEventLogRepository(deps),
    setupProfiles: new SqliteSetupProfileRepository(deps),
    transaction: <TResult>(work: () => TResult): TResult => runInTransaction(db, work),
    close: (): void => {
      if (db.isOpen) {
        db.close();
      }
    },
  };
}
