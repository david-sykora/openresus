import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";

const MISSING_FILE_CODES: ReadonlySet<string> = new Set(["ENOENT", "ENOTDIR", "EISDIR"]);

/** File access injected into the command so it can be tested without real files. */
export interface SystemAccess {
  /** Content of a repository-relative file, or undefined when it does not exist or is outside the repository. */
  readonly readTextFile: (path: string) => string | undefined;
}

function readInsideRoot(repositoryRoot: string, path: string): string | undefined {
  const fullPath = resolve(repositoryRoot, path);
  if (!fullPath.startsWith(`${repositoryRoot}${sep}`)) {
    return undefined;
  }
  try {
    return readFileSync(fullPath, "utf8");
  } catch (error: unknown) {
    // A missing file or a directory is a normal answer ("no such file");
    // any other failure (permissions, I/O) is unexpected and rethrown.
    if (error instanceof Error && "code" in error && MISSING_FILE_CODES.has(String(error.code))) {
      return undefined;
    }
    throw error;
  }
}

/**
 * Creates system access bound to a repository root.
 *
 * @param repositoryRoot - Absolute path of the repository.
 * @returns Access that reads only below the root.
 */
export function createSystemAccess(repositoryRoot: string): SystemAccess {
  const root = resolve(repositoryRoot);
  return {
    readTextFile: (path: string): string | undefined => readInsideRoot(root, path),
  };
}
