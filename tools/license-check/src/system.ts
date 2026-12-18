import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

import { LicenseCheckError } from "./errors.js";

const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;

/** Thin wrappers around the file system and pnpm, injected into the CLI. */
export interface SystemAccess {
  /** Absolute path of the repository root. */
  readonly repositoryRoot: string;
  /** Reads a text file relative to the repository root; `undefined` when it does not exist. */
  readonly readTextFile: (path: string) => string | undefined;
  /** Runs `pnpm licenses list --json` in the repository root and returns its output. */
  readonly listLicenses: () => string;
}

function describeFailure(error: unknown): string {
  if (error instanceof Error && "stdout" in error && error.stdout instanceof Buffer) {
    const output = error.stdout.toString("utf8").trim();
    if (output.length > 0) {
      return output;
    }
  }
  return error instanceof Error ? error.message : String(error);
}

/** Creates system access bound to a repository root. */
export function createSystemAccess(repositoryRoot: string): SystemAccess {
  return {
    repositoryRoot,
    readTextFile: (path: string): string | undefined => {
      const fullPath = `${repositoryRoot}/${path}`;
      return existsSync(fullPath) ? readFileSync(fullPath, "utf8") : undefined;
    },
    listLicenses: (): string => {
      try {
        return execFileSync("pnpm", ["licenses", "list", "--json"], {
          cwd: repositoryRoot,
          maxBuffer: MAX_OUTPUT_BYTES,
          stdio: ["ignore", "pipe", "pipe"],
        }).toString("utf8");
      } catch (error: unknown) {
        // pnpm failing (no lockfile, not installed) is a configuration problem
        // of the environment, reported with pnpm's own message (exit code 2).
        throw new LicenseCheckError(
          `"pnpm licenses list --json" failed: ${describeFailure(error)}`,
        );
      }
    },
  };
}
