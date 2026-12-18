import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;

/** Thin wrappers around git and the file system, injected into the CLI. */
export interface SystemAccess {
  readonly listRepositoryFiles: () => readonly string[];
  readonly listStagedFiles: () => readonly string[];
  readonly readWorkingFile: (path: string) => Uint8Array;
  readonly readStagedFile: (path: string) => Uint8Array;
  readonly readTextFile: (path: string) => string | undefined;
}

function runGit(args: readonly string[], cwd: string): Buffer {
  return execFileSync("git", args, { cwd, maxBuffer: MAX_OUTPUT_BYTES });
}

function splitNulSeparated(output: Buffer): readonly string[] {
  return output
    .toString("utf8")
    .split("\0")
    .filter((entry) => entry.length > 0);
}

/** Creates system access bound to a repository root. */
export function createSystemAccess(repositoryRoot: string): SystemAccess {
  return {
    listRepositoryFiles: (): readonly string[] =>
      splitNulSeparated(
        runGit(["ls-files", "-z", "--cached", "--others", "--exclude-standard"], repositoryRoot),
      ).filter((path) => existsSync(`${repositoryRoot}/${path}`)),
    listStagedFiles: (): readonly string[] =>
      splitNulSeparated(
        runGit(["diff", "--cached", "--name-only", "-z", "--diff-filter=ACMR"], repositoryRoot),
      ),
    readWorkingFile: (path: string): Uint8Array => readFileSync(`${repositoryRoot}/${path}`),
    readStagedFile: (path: string): Uint8Array => runGit(["show", `:${path}`], repositoryRoot),
    readTextFile: (path: string): string | undefined => {
      const fullPath = path.startsWith("/") ? path : `${repositoryRoot}/${path}`;
      return existsSync(fullPath) ? readFileSync(fullPath, "utf8") : undefined;
    },
  };
}
