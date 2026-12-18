import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { assertAllRegistered, toMigrations } from "./migration-files.js";

import type { SqlFile } from "./migration-files.js";
import type { Migration } from "./migrations.js";

/** Folder of the numbered SQL files shipped with the server (`apps/server/migrations`). */
export const MIGRATIONS_DIRECTORY: string = join(import.meta.dirname, "..", "..", "migrations");

/**
 * Reads every migration file. Each file is read by its literal name, so the
 * path never depends on a value computed at run time; adding a migration means
 * adding its line here next to the new `.sql` file. {@link readBundledMigrations}
 * refuses to run when the folder and this list differ.
 */
function readRegisteredFiles(): readonly SqlFile[] {
  return [
    {
      fileName: "0001_init.sql",
      sql: readFileSync(join(MIGRATIONS_DIRECTORY, "0001_init.sql"), "utf8"),
    },
    {
      fileName: "0002_session_devices.sql",
      sql: readFileSync(join(MIGRATIONS_DIRECTORY, "0002_session_devices.sql"), "utf8"),
    },
    {
      fileName: "0003_setup_profiles.sql",
      sql: readFileSync(join(MIGRATIONS_DIRECTORY, "0003_setup_profiles.sql"), "utf8"),
    },
    {
      fileName: "0004_monitor_model.sql",
      sql: readFileSync(join(MIGRATIONS_DIRECTORY, "0004_monitor_model.sql"), "utf8"),
    },
    {
      fileName: "0005_drop_reports.sql",
      sql: readFileSync(join(MIGRATIONS_DIRECTORY, "0005_drop_reports.sql"), "utf8"),
    },
    {
      fileName: "0006_session_setup_profiles.sql",
      sql: readFileSync(join(MIGRATIONS_DIRECTORY, "0006_session_setup_profiles.sql"), "utf8"),
    },
  ];
}

/**
 * Reads the migrations shipped in `apps/server/migrations`, sorted by version.
 *
 * @returns The migrations in version order.
 * @throws {MigrationError} `INVALID_MIGRATIONS` when the folder holds a `.sql`
 *   file that is not registered in this module (it would be skipped silently),
 *   or a registered file has a malformed name.
 */
export function readBundledMigrations(): readonly Migration[] {
  const files = readRegisteredFiles();
  assertAllRegistered(
    readdirSync(MIGRATIONS_DIRECTORY),
    files.map((file) => file.fileName),
  );
  return toMigrations(files);
}
