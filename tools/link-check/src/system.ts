import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import type { CheckSystem } from "./check.js";

const MAX_OUTPUT_BYTES = 256 * 1024 * 1024;
const MISSING_FILE_CODES: ReadonlySet<string> = new Set(["ENOENT", "ENOTDIR", "EISDIR"]);

/** Fields of one record of `git check-attr -z`: path, attribute, value. */
const ATTRIBUTE_FIELDS = 3;

function git(repositoryRoot: string, args: readonly string[], input = ""): readonly string[] {
  return execFileSync("git", args, { cwd: repositoryRoot, input, maxBuffer: MAX_OUTPUT_BYTES })
    .toString("utf8")
    .split("\0")
    .filter((entry) => entry !== "");
}

/**
 * The files that `git archive` leaves out because of the git attribute `export-ignore`. They are
 * not part of the published tree, so nothing in it may link to them.
 */
function exportIgnored(repositoryRoot: string, files: readonly string[]): ReadonlySet<string> {
  const fields = git(
    repositoryRoot,
    ["check-attr", "-z", "--stdin", "export-ignore"],
    files.map((file) => `${file}\0`).join(""),
  );
  return new Set(
    fields.filter(
      (_, index) => index % ATTRIBUTE_FIELDS === 0 && fields[index + 2] !== "unspecified",
    ),
  );
}

/** Text of a file below the repository root, or `undefined` when there is none. */
export function readRepositoryFile(repositoryRoot: string, path: string): string | undefined {
  try {
    return readFileSync(join(repositoryRoot, path), "utf8");
  } catch (error: unknown) {
    // A missing file is a normal answer ("no such file"); any other failure is unexpected.
    if (error instanceof Error && "code" in error && MISSING_FILE_CODES.has(String(error.code))) {
      return undefined;
    }
    throw error;
  }
}

/** The tracked files of the working tree that still exist, with `/` separators. */
export function listTrackedFiles(repositoryRoot: string): readonly string[] {
  return git(repositoryRoot, ["ls-files", "-z", "--cached"]).filter((path) =>
    existsSync(join(repositoryRoot, path)),
  );
}

/** File access of the check: the tracked files that `git archive` would publish. */
export function createCheckSystem(repositoryRoot: string): CheckSystem {
  return {
    listFiles: (): readonly string[] => {
      const tracked = listTrackedFiles(repositoryRoot);
      const ignored = exportIgnored(repositoryRoot, tracked);
      return tracked.filter((path) => !ignored.has(path));
    },
    readTextFile: (path: string): string | undefined => readRepositoryFile(repositoryRoot, path),
  };
}
