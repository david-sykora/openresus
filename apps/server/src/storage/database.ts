import { DatabaseSync } from "node:sqlite";

import { StorageValidationError } from "./errors.js";

/** Path that makes SQLite keep the database in memory (tests). */
export const IN_MEMORY_PATH = ":memory:";

/** How long a statement waits for a lock held by another connection, in milliseconds. */
export const BUSY_TIMEOUT_MS = 5000;

/**
 * `synchronous = NORMAL` with WAL: a commit does not wait for the disk, only a checkpoint does. The
 * database stays consistent; a power loss may lose the newest commits. Every message of a client
 * that is logged commits once, so a wait for the disk on each one limited the whole server.
 */
const PRAGMAS = `PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = ${String(BUSY_TIMEOUT_MS)};`;

/**
 * Opens the SQLite database at `path` with the settings the server relies on:
 * write-ahead logging (database files only; an in-memory database has no
 * journal file) with `synchronous = NORMAL`, foreign keys enforced, and a busy timeout of
 * {@link BUSY_TIMEOUT_MS}.
 *
 * @param path - File path of the database, or {@link IN_MEMORY_PATH}.
 * @returns The open database. The caller closes it.
 * @throws {StorageValidationError} when `path` is empty (SQLite would open a
 *   throw-away database).
 * @throws {Error} when SQLite cannot open the file or the file is not a database.
 */
export function openDatabase(path: string): DatabaseSync {
  if (path.length === 0) {
    throw new StorageValidationError("database path", ["path: must not be empty"]);
  }
  const db = new DatabaseSync(path, { timeout: BUSY_TIMEOUT_MS });
  try {
    db.exec(PRAGMAS);
  } catch (error: unknown) {
    // The file opened but could not be configured (for example it is not a
    // database): release the handle and let the caller see the original error.
    db.close();
    throw error;
  }
  return db;
}

/**
 * Runs `work` in one transaction: committed when it returns, rolled back when
 * it throws. The transaction takes the write lock at once (`BEGIN IMMEDIATE`)
 * so a concurrent writer waits instead of failing half way. When a transaction
 * is already open, `work` joins it and the outer code decides.
 *
 * @param db - The open database.
 * @param work - Synchronous work to run in the transaction.
 * @returns What `work` returns.
 */
export function runInTransaction<TResult>(db: DatabaseSync, work: () => TResult): TResult {
  if (db.isTransaction) {
    return work();
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error: unknown) {
    // Undo the partial work, then rethrow the original failure to the caller.
    db.exec("ROLLBACK");
    throw error;
  }
}
