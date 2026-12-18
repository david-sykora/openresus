import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { resolve, sep } from "node:path";

const MAX_OUTPUT_BYTES = 64 * 1024 * 1024;
const MISSING_FILE_CODES: ReadonlySet<string> = new Set(["ENOENT", "ENOTDIR", "EISDIR"]);

/** File system and git access injected into the command so it can be tested without real files. */
export interface SystemAccess {
  /** Repository-relative paths (forward slashes) of tracked and untracked, not ignored files. */
  readonly listFiles: () => readonly string[];
  /** Content of a repository-relative file, or undefined when it does not exist or is outside the repository. */
  readonly readTextFile: (path: string) => string | undefined;
}

function listGitFiles(repositoryRoot: string): readonly string[] {
  return execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
    cwd: repositoryRoot,
    maxBuffer: MAX_OUTPUT_BYTES,
  })
    .toString("utf8")
    .split("\0")
    .filter((path) => path.length > 0 && existsSync(resolve(repositoryRoot, path)));
}

function readInsideRoot(repositoryRoot: string, path: string): string | undefined {
  const fullPath = resolve(repositoryRoot, path);
  if (!fullPath.startsWith(`${repositoryRoot}${sep}`)) {
    return undefined;
  }
  try {
    return readFileSync(fullPath, "utf8");
  } catch (error: unknown) {
    // A missing file or a directory is a normal answer ("no such test file");
    // any other failure (permissions, I/O) is unexpected and rethrown.
    if (error instanceof Error && "code" in error && MISSING_FILE_CODES.has(String(error.code))) {
      return undefined;
    }
    throw error;
  }
}

/** Creates system access bound to a repository root. */
export function createSystemAccess(repositoryRoot: string): SystemAccess {
  const root = resolve(repositoryRoot);
  return {
    listFiles: (): readonly string[] => listGitFiles(root),
    readTextFile: (path: string): string | undefined => readInsideRoot(root, path),
  };
}
