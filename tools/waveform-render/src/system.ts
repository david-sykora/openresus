import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, resolve, sep } from "node:path";

const MISSING_FILE_CODES: ReadonlySet<string> = new Set(["ENOENT", "ENOTDIR", "EISDIR"]);

/** File system access injected into the commands so they can be tested without real files. */
export interface SystemAccess {
  /** Names of the files directly inside a repository-relative folder, sorted; empty when it does not exist. */
  readonly listFiles: (directory: string) => readonly string[];
  /** Content of a repository-relative file, or undefined when it does not exist or is outside the repository. */
  readonly readTextFile: (path: string) => string | undefined;
  /** Bytes of a repository-relative file, or undefined when it does not exist or is outside the repository. */
  readonly readBinaryFile: (path: string) => Uint8Array | undefined;
  /** Writes a repository-relative file, creating its folder; throws when the path is outside the repository. */
  readonly writeFile: (path: string, content: string | Uint8Array) => void;
}

function isInside(root: string, fullPath: string): boolean {
  return fullPath.startsWith(`${root}${sep}`);
}

function isMissingError(error: unknown): boolean {
  return error instanceof Error && "code" in error && MISSING_FILE_CODES.has(String(error.code));
}

function listInsideRoot(root: string, directory: string): readonly string[] {
  const fullDirectory = resolve(root, directory);
  if (fullDirectory !== root && !isInside(root, fullDirectory)) {
    return [];
  }
  try {
    return readdirSync(fullDirectory, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .sort();
  } catch (error: unknown) {
    // A missing folder simply has no files; any other failure is unexpected and rethrown.
    if (isMissingError(error)) {
      return [];
    }
    throw error;
  }
}

function readInsideRoot(root: string, path: string): Buffer | undefined {
  const fullPath = resolve(root, path);
  if (!isInside(root, fullPath)) {
    return undefined;
  }
  try {
    return readFileSync(fullPath);
  } catch (error: unknown) {
    // A missing file or a folder is a normal answer ("no such file");
    // any other failure (permissions, I/O) is unexpected and rethrown.
    if (isMissingError(error)) {
      return undefined;
    }
    throw error;
  }
}

function writeInsideRoot(root: string, path: string, content: string | Uint8Array): void {
  const fullPath = resolve(root, path);
  if (!isInside(root, fullPath)) {
    throw new Error(`refusing to write outside the repository: ${path}`);
  }
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, content);
}

/**
 * Creates system access bound to a repository root.
 *
 * @param repositoryRoot - Absolute path of the repository.
 * @returns Access that cannot read or write outside the repository.
 */
export function createSystemAccess(repositoryRoot: string): SystemAccess {
  const root = resolve(repositoryRoot);
  return {
    listFiles: (directory) => listInsideRoot(root, directory),
    readTextFile: (path) => readInsideRoot(root, path)?.toString("utf8"),
    readBinaryFile: (path): Uint8Array | undefined => {
      const content = readInsideRoot(root, path);
      return content === undefined ? undefined : new Uint8Array(content);
    },
    writeFile: (path, content): void => {
      writeInsideRoot(root, path, content);
    },
  };
}
