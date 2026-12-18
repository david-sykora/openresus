import { z } from "zod";

import type { WallClock } from "@openresus/kernel";

import { runInTransaction } from "./database.js";
import { MigrationError, StorageCorruptionError } from "./errors.js";
import { describeIssues } from "./row-reader.js";

import type { DatabaseSync } from "node:sqlite";

/** One numbered schema change. */
export interface Migration {
  /** Position in the sequence, starting at 1 without gaps. */
  readonly version: number;
  /** Name from the file name (`init` for `0001_init.sql`). */
  readonly name: string;
  /** The SQL to run. It may contain several statements. */
  readonly sql: string;
}

/** What {@link migrate} did. */
export interface MigrationResult {
  /** Schema version of the database afterwards: the highest known migration, or 0 when there are none. */
  readonly version: number;
  /** Versions applied by this call, in order; empty when the database was up to date. */
  readonly applied: readonly number[];
}

const CREATE_VERSION_TABLE = `CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER NOT NULL PRIMARY KEY,
  name TEXT NOT NULL,
  applied_at TEXT NOT NULL
) STRICT`;

const VersionRowSchema = z.strictObject({ version: z.int().nonnegative() });

function label(migration: Migration): string {
  return `${String(migration.version).padStart(4, "0")}_${migration.name}`;
}

function assertSequential(migrations: readonly Migration[]): void {
  const versions = migrations.map((migration) => migration.version);
  const problems = versions.flatMap((version, index) =>
    version === index + 1 ? [] : [`expected version ${String(index + 1)}, got ${String(version)}`],
  );
  if (problems.length > 0) {
    throw new MigrationError(
      "INVALID_MIGRATIONS",
      `Migrations must be numbered 1, 2, 3 ... in order without gaps or duplicates: ${problems.join("; ")}`,
    );
  }
}

/**
 * Reads the schema version of a database. Creates the `schema_version` table
 * when it does not exist yet (a new database).
 *
 * @param db - The open database.
 * @returns The highest recorded version, or 0 when none was applied.
 * @throws {StorageCorruptionError} when the table holds something unexpected.
 */
export function readSchemaVersion(db: DatabaseSync): number {
  db.exec(CREATE_VERSION_TABLE);
  const row = db.prepare("SELECT COALESCE(MAX(version), 0) AS version FROM schema_version").get();
  const result = VersionRowSchema.safeParse(row);
  if (!result.success) {
    throw new StorageCorruptionError("schema_version", describeIssues(result.error));
  }
  return result.data.version;
}

function applyOne(db: DatabaseSync, migration: Migration, wallClock: WallClock): boolean {
  try {
    return runInTransaction(db, () => {
      // Re-checked under the write lock: another process may have applied it meanwhile.
      if (readSchemaVersion(db) >= migration.version) {
        return false;
      }
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_version (version, name, applied_at) VALUES (?, ?, ?)").run(
        migration.version,
        migration.name,
        wallClock.nowIso(),
      );
      return true;
    });
  } catch (error: unknown) {
    // The transaction was rolled back; report which migration failed and why.
    const reason = error instanceof Error ? error.message : "unknown error";
    throw new MigrationError("MIGRATION_FAILED", `Migration ${label(migration)} failed: ${reason}`);
  }
}

/**
 * Brings the database to the newest schema version.
 *
 * Every pending migration runs in its own transaction and is recorded in
 * `schema_version`, so a failure leaves the earlier ones applied and the
 * failing one undone, and running it again continues from there. Calling it on
 * an up-to-date database changes nothing.
 *
 * @param db - The open database.
 * @param migrations - All migrations of this code, numbered 1, 2, 3 ... in order.
 * @param wallClock - Provides the `applied_at` timestamp.
 * @returns The resulting version and the versions applied now.
 * @throws {MigrationError} `SCHEMA_TOO_NEW` when the database is at a version
 *   this code does not know (it was migrated by a newer server): nothing is
 *   changed. `INVALID_MIGRATIONS` when `migrations` is not numbered in
 *   sequence. `MIGRATION_FAILED` when a migration raises an error.
 */
export function migrate(
  db: DatabaseSync,
  migrations: readonly Migration[],
  wallClock: WallClock,
): MigrationResult {
  assertSequential(migrations);
  const latest = migrations.length;
  const current = readSchemaVersion(db);
  if (current > latest) {
    throw new MigrationError(
      "SCHEMA_TOO_NEW",
      `The database is at schema version ${String(current)} but this server only knows version ${String(latest)}; upgrade the server`,
    );
  }
  const applied: number[] = [];
  for (const migration of migrations) {
    if (migration.version > current && applyOne(db, migration, wallClock)) {
      applied.push(migration.version);
    }
  }
  return { version: latest, applied };
}
