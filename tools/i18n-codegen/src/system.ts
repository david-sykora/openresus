import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

import { I18nCodegenError } from "./errors.js";

const MISSING_FILE_CODES: ReadonlySet<string> = new Set(["ENOENT", "ENOTDIR", "EISDIR"]);

/** File system access injected into the commands so they can be tested without real files. */
export interface SystemAccess {
  /** Repository-relative paths (forward slashes) of all files below a repository-relative directory, recursively. */
  readonly listFiles: (directory: string) => readonly string[];
  /** Content of a repository-relative file, or undefined when it does not exist or is outside the repository. */
  readonly readTextFile: (path: string) => string | undefined;
  /** Writes a repository-relative file, creating its folder; throws when the path is outside the repository. */
  readonly writeTextFile: (path: string, text: string) => void;
}

function isInside(root: string, fullPath: string): boolean {
  return fullPath.startsWith(`${root}${sep}`);
}

function listBelow(root: string, directory: string): readonly string[] {
  const fullDirectory = resolve(root, directory);
  if (!isInside(root, fullDirectory)) {
    return [];
  }
  try {
    return readdirSync(fullDirectory, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => resolve(entry.parentPath, entry.name))
      .map((fullPath) =>
        fullPath
          .slice(root.length + 1)
          .split(sep)
          .join("/"),
      )
      .sort();
  } catch (error: unknown) {
    // A missing folder simply has no files; any other failure is unexpected and rethrown.
    if (error instanceof Error && "code" in error && MISSING_FILE_CODES.has(String(error.code))) {
      return [];
    }
    throw error;
  }
}

function readInsideRoot(root: string, path: string): string | undefined {
  const fullPath = resolve(root, path);
  if (!isInside(root, fullPath)) {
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

function writeInsideRoot(root: string, path: string, text: string): void {
  const fullPath = resolve(root, path);
  if (!isInside(root, fullPath)) {
    throw new I18nCodegenError(`refusing to write outside the repository: ${path}`);
  }
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, text, "utf8");
}

/** Creates system access bound to a repository root. */
export function createSystemAccess(repositoryRoot: string): SystemAccess {
  const root = resolve(repositoryRoot);
  return {
    listFiles: (directory: string): readonly string[] => listBelow(root, directory),
    readTextFile: (path: string): string | undefined => readInsideRoot(root, path),
    writeTextFile: (path: string, text: string): void => {
      writeInsideRoot(root, path, text);
    },
  };
}
