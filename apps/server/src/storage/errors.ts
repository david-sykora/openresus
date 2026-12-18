import { AppError } from "@openresus/kernel";

/** Machine-readable reason of a {@link StorageCorruptionError}. */
export type StorageCorruptionErrorCode = "STORAGE_CORRUPTION";

/**
 * A row that was read from the database does not satisfy the protocol
 * schemas, for example a JSON column that is not valid JSON or an unknown
 * status. The row is logged (never its content) and never handed to callers.
 */
export class StorageCorruptionError extends AppError<StorageCorruptionErrorCode> {
  /** Table the corrupt row was read from. */
  readonly table: string;
  /** What is wrong, one entry per failing field (`path: message`), without values. */
  readonly problems: readonly string[];

  /**
   * @param table - Table the corrupt row was read from.
   * @param problems - What is wrong, one entry per failing field.
   */
  constructor(table: string, problems: readonly string[]) {
    super(
      "STORAGE_CORRUPTION",
      `Corrupt row in table ${table}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
    this.table = table;
    this.problems = problems;
  }
}

/** Machine-readable reason of a {@link StorageValidationError}. */
export type StorageValidationErrorCode = "INVALID_INPUT";

/**
 * A value handed to storage (a new record, a paging option, a path) is not
 * valid, so nothing was written. This is a caller bug, not a data problem.
 */
export class StorageValidationError extends AppError<StorageValidationErrorCode> {
  /** What is wrong, one entry per failing field (`path: message`), without values. */
  readonly problems: readonly string[];

  /**
   * @param subject - What was being validated (for example `new session`).
   * @param problems - What is wrong, one entry per failing field.
   */
  constructor(subject: string, problems: readonly string[]) {
    super(
      "INVALID_INPUT",
      `Invalid ${subject}:\n${problems.map((problem) => `- ${problem}`).join("\n")}`,
    );
    this.problems = problems;
  }
}

/** Machine-readable reason of a {@link StorageConflictError}. */
export type StorageConflictErrorCode = "CONFLICT";

/**
 * A record could not be written because it collides with an existing one: a
 * second non-ended session with the same code, or a repeated identifier.
 * Callers may retry with a different code.
 */
export class StorageConflictError extends AppError<StorageConflictErrorCode> {
  /** Table the write was rejected in. */
  readonly table: string;

  /**
   * @param table - Table the write was rejected in.
   */
  constructor(table: string) {
    super("CONFLICT", `A record in table ${table} collides with an existing record`);
    this.table = table;
  }
}

/** Machine-readable reason of a {@link StorageReferenceError}. */
export type StorageReferenceErrorCode = "UNKNOWN_REFERENCE";

/**
 * A record could not be written because it refers to a record that does not
 * exist, for example a device or an event of a session that is gone (it may
 * have been purged in the meantime).
 */
export class StorageReferenceError extends AppError<StorageReferenceErrorCode> {
  /** Table the write was rejected in. */
  readonly table: string;

  /**
   * @param table - Table the write was rejected in.
   */
  constructor(table: string) {
    super("UNKNOWN_REFERENCE", `A record in table ${table} refers to a record that does not exist`);
    this.table = table;
  }
}

/** Machine-readable reason of a {@link MigrationError}. */
export type MigrationErrorCode = "SCHEMA_TOO_NEW" | "INVALID_MIGRATIONS" | "MIGRATION_FAILED";

/**
 * The schema could not be brought to the version this code expects.
 *
 * - `SCHEMA_TOO_NEW`: the database was migrated by a newer version of the
 *   server; the server refuses to start so it does not corrupt it.
 * - `INVALID_MIGRATIONS`: the migration files are not numbered `0001`, `0002`
 *   ... without gaps or duplicates, or a file name is malformed.
 * - `MIGRATION_FAILED`: a migration raised an error; it was rolled back.
 *
 * The constructor is {@link AppError}'s: `new MigrationError(code, message)`.
 */
export class MigrationError extends AppError<MigrationErrorCode> {}
