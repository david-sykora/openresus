import { MigrationError } from "./errors.js";

import type { Migration } from "./migrations.js";

const FILE_NAME_PATTERN = /^(\d{4})_([a-z][a-z0-9_]*)\.sql$/u;

/** Version and name encoded in a migration file name. */
export interface MigrationFileName {
  /** Version, from the four digits. */
  readonly version: number;
  /** Name, from the part after the underscore. */
  readonly name: string;
}

/** A migration file as read from disk. */
export interface SqlFile {
  /** File name without a folder, `NNNN_name.sql`. */
  readonly fileName: string;
  /** Content of the file. */
  readonly sql: string;
}

/**
 * Parses a migration file name of the form `NNNN_name.sql` (four digits, then
 * a lower case name with letters, digits and underscores).
 *
 * @param fileName - File name without a folder.
 * @returns Version and name, or `undefined` when the name has another shape.
 */
export function parseMigrationFileName(fileName: string): MigrationFileName | undefined {
  const match = FILE_NAME_PATTERN.exec(fileName);
  const digits = match?.[1];
  const name = match?.[2];
  if (digits === undefined || name === undefined) {
    return undefined;
  }
  return { version: Number(digits), name };
}

/**
 * Checks that every `.sql` file of the migrations folder is registered, so no
 * schema change is skipped silently because its file was never listed.
 *
 * @param present - Names of the entries in the migrations folder.
 * @param registered - File names the code reads.
 * @throws {MigrationError} `INVALID_MIGRATIONS` naming the unregistered files.
 */
export function assertAllRegistered(
  present: readonly string[],
  registered: readonly string[],
): void {
  const known = new Set(registered);
  const unregistered = present
    .filter((fileName) => fileName.endsWith(".sql") && !known.has(fileName))
    .toSorted();
  if (unregistered.length > 0) {
    throw new MigrationError(
      "INVALID_MIGRATIONS",
      `Migration files not registered in bundled-migrations.ts: ${unregistered.join(", ")}`,
    );
  }
}

/**
 * Turns migration files into migrations, sorted by version. A file with any
 * other name than `NNNN_name.sql` is an error, so a typo cannot silently skip a
 * schema change.
 *
 * @param files - The `.sql` files of the migrations folder, in any order.
 * @returns The migrations in version order. Gaps and duplicates are not
 *   checked here; `migrate` rejects them.
 * @throws {MigrationError} `INVALID_MIGRATIONS` for a malformed file name.
 */
export function toMigrations(files: readonly SqlFile[]): readonly Migration[] {
  const migrations = files.map((file): Migration => {
    const parsed = parseMigrationFileName(file.fileName);
    if (parsed === undefined) {
      throw new MigrationError(
        "INVALID_MIGRATIONS",
        `Migration file ${file.fileName} must be named NNNN_name.sql (four digits, lower case name)`,
      );
    }
    return { version: parsed.version, name: parsed.name, sql: file.sql };
  });
  return migrations.toSorted((left, right) => left.version - right.version);
}
