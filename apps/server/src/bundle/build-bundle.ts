import { execFileSync } from "node:child_process";
import { cpSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import process from "node:process";

import { build } from "esbuild";

import type { Metafile } from "esbuild";

/** Root of the server package (`apps/server`). */
const SERVER_ROOT: string = join(import.meta.dirname, "..", "..");

/** Root of the repository. */
const REPOSITORY_ROOT: string = join(SERVER_ROOT, "..", "..");

/** Folder of the bundle inside the output directory. */
export const BUNDLE_DIRECTORY = join("server", "bin");

/** Name of the bundled server file. */
export const BUNDLE_FILE_NAME = "main.mjs";

/** Folder of the SQL migrations inside the output directory. */
export const MIGRATIONS_DIRECTORY_NAME = "migrations";

/** Name of the GPL text of OpenResus, in the repository and in the output directory. */
export const LICENCE_FILE_NAME = "LICENSE";

/** Name of the file with the licences of the bundled packages, in the output directory. */
export const NOTICES_FILE_NAME = "THIRD-PARTY-NOTICES.txt";

/** Name of the file with the licence of the fonts of the device screens, in the output directory. */
export const FONT_LICENCE_FILE_NAME = "OFL.txt";

/** The command that writes the licence files. */
const NOTICES_COMMAND = join("tools", "license-check", "src", "notices", "main.ts");

/** Oldest Node.js version the bundle is built for. */
const NODE_TARGET = "node24";

/**
 * Makes `require` available in the ES module bundle: bundled CommonJS packages call it for
 * Node built-ins, which esbuild leaves external.
 */
const REQUIRE_BANNER =
  'import { createRequire as openresusCreateRequire } from "node:module";\n' +
  "const require = openresusCreateRequire(import.meta.url);";

/** What {@link buildServerBundle} needs. */
export interface BuildServerBundleOptions {
  /**
   * Directory that receives `server/bin/main.mjs`, `migrations/` and the licence files; it is not
   * created empty first.
   */
  readonly outDirectory: string;
}

/** Where {@link buildServerBundle} wrote its files. */
export interface BuiltServerBundle {
  /** The bundled server: `node <bundlePath>` starts it. */
  readonly bundlePath: string;
  /** The folder with the SQL migrations the bundle reads. */
  readonly migrationsDirectory: string;
  /** The notices of the bundled third-party packages. */
  readonly noticesPath: string;
}

/** The source files whose code is in the bundle. */
function bundledFiles(metafile: Metafile): readonly string[] {
  return Object.values(metafile.outputs).flatMap((output) =>
    Object.entries(output.inputs)
      .filter(([, input]) => input.bytesInOutput > 0)
      .map(([file]) => file),
  );
}

/**
 * Writes the licence files with the notices command of `tools/license-check`. It runs as a process
 * of its own, because the server package does not depend on a repository tool.
 *
 * @throws Error when a bundled package has no licence text; the command prints which one.
 */
function writeLicenceFiles(outDirectory: string, metafile: Metafile): void {
  execFileSync(process.execPath, ["--import", "tsx", NOTICES_COMMAND, outDirectory], {
    cwd: REPOSITORY_ROOT,
    input: JSON.stringify(bundledFiles(metafile)),
    stdio: ["pipe", "inherit", "inherit"],
  });
}

/**
 * Bundles the server (`apps/server/src/main.ts`) into one ES module file for Node 24.
 * Every npm dependency and workspace package is inlined; only `node:*` built-ins stay external,
 * so the file runs with nothing installed next to it.
 *
 * The file is `<outDirectory>/server/bin/main.mjs` and the SQL migrations are copied to
 * `<outDirectory>/migrations`. That is the place `bundled-migrations.ts` expects relative to its
 * own file (two folders up, then `migrations`), so the server code needs no second path. Files of
 * an earlier build in these two folders are removed first.
 *
 * Beside them it writes `LICENSE`, `THIRD-PARTY-NOTICES.txt` with the licence texts of the packages
 * in the bundle, and `OFL.txt` with the licence of the screen fonts that the images ship in the web
 * app.
 *
 * @param options - Output directory.
 * @returns The paths of the bundle, of the migrations and of the notices.
 * @throws Error when a bundled package has no licence text (see `licence-fallbacks.ts` of
 *   `tools/license-check`).
 */
export async function buildServerBundle(
  options: BuildServerBundleOptions,
): Promise<BuiltServerBundle> {
  const outDirectory = resolve(options.outDirectory);
  const bundleDirectory = join(outDirectory, BUNDLE_DIRECTORY);
  const migrationsDirectory = join(outDirectory, MIGRATIONS_DIRECTORY_NAME);
  const bundlePath = join(bundleDirectory, BUNDLE_FILE_NAME);
  rmSync(join(outDirectory, "server"), { recursive: true, force: true });
  rmSync(migrationsDirectory, { recursive: true, force: true });
  const { metafile } = await build({
    absWorkingDir: REPOSITORY_ROOT,
    entryPoints: [join(SERVER_ROOT, "src", "main.ts")],
    outfile: bundlePath,
    bundle: true,
    platform: "node",
    format: "esm",
    target: NODE_TARGET,
    banner: { js: REQUIRE_BANNER },
    legalComments: "none",
    metafile: true,
    logLevel: "warning",
  });
  cpSync(join(SERVER_ROOT, MIGRATIONS_DIRECTORY_NAME), migrationsDirectory, { recursive: true });
  writeLicenceFiles(outDirectory, metafile);
  return {
    bundlePath,
    migrationsDirectory,
    noticesPath: join(outDirectory, NOTICES_FILE_NAME),
  };
}
