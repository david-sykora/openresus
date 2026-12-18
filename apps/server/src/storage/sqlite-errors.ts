/** SQLite extended result code of a violated primary key. */
const SQLITE_CONSTRAINT_PRIMARYKEY = 1555;

/** SQLite extended result code of a violated unique index. */
const SQLITE_CONSTRAINT_UNIQUE = 2067;

/** SQLite extended result code of a violated foreign key. */
const SQLITE_CONSTRAINT_FOREIGNKEY = 787;

/**
 * Tells whether an error thrown by `node:sqlite` is a violated foreign key (a
 * row refers to a row that does not exist).
 *
 * @param error - Anything that was thrown.
 * @returns `true` for a foreign key violation.
 */
export function isForeignKeyViolation(error: unknown): boolean {
  return (
    error instanceof Error && "errcode" in error && error.errcode === SQLITE_CONSTRAINT_FOREIGNKEY
  );
}

/**
 * Tells whether an error thrown by `node:sqlite` is a violated primary key or
 * unique index (a duplicate), as opposed to any other failure.
 *
 * @param error - Anything that was thrown.
 * @returns `true` for a duplicate key or duplicate unique value.
 */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Error &&
    "errcode" in error &&
    (error.errcode === SQLITE_CONSTRAINT_UNIQUE || error.errcode === SQLITE_CONSTRAINT_PRIMARYKEY)
  );
}
