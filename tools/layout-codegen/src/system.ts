import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

import { LayoutCodegenError } from "./errors.js";

const MISSING_FILE_CODES: ReadonlySet<string> = new Set(["ENOENT", "ENOTDIR", "EISDIR"]);

/** File system access injected into the commands so they can be tested without real files. */
export interface SystemAccess {
  /** Names of the folders directly inside a repository-relative folder, sorted; empty when it does not exist. */
  readonly listDirectories: (directory: string) => readonly string[];
  /** Content of a repository-relative file, or undefined when it does not exist or is outside the repository. */
  readonly readTextFile: (path: string) => string | undefined;
  /** Writes a repository-relative file, creating its folder; throws when the path is outside the repository. */
  readonly writeTextFile: (path: string, text: string) => void;
}

function isInside(root: string, fullPath: string): boolean {
  return fullPath.startsWith(`${root}${sep}`);
}

function isMissingError(error: unknown): boolean {
  return error instanceof Error && "code" in error && MISSING_FILE_CODES.has(String(error.code));
}

function listFolders(root: string, directory: string): readonly string[] {
  const fullDirectory = resolve(root, directory);
  if (fullDirectory !== root && !isInside(root, fullDirectory)) {
    return [];
  }
  try {
    return readdirSync(fullDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error: unknown) {
    // A missing folder simply has no sub-folders; any other failure is unexpected and rethrown.
    if (isMissingError(error)) {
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
    if (isMissingError(error)) {
      return undefined;
    }
    throw error;
  }
}

function writeInsideRoot(root: string, path: string, text: string): void {
  const fullPath = resolve(root, path);
  if (!isInside(root, fullPath)) {
    throw new LayoutCodegenError(`refusing to write outside the repository: ${path}`);
  }
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, text, "utf8");
}

/** Creates system access bound to a repository root. */
export function createSystemAccess(repositoryRoot: string): SystemAccess {
  const root = resolve(repositoryRoot);
  return {
    listDirectories: (directory: string): readonly string[] => listFolders(root, directory),
    readTextFile: (path: string): string | undefined => readInsideRoot(root, path),
    writeTextFile: (path: string, text: string): void => {
      writeInsideRoot(root, path, text);
    },
  };
}
