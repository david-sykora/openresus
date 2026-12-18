import { posix } from "node:path";

import { isObjectId } from "./stamp.js";

import type { StampStore } from "./ports.js";

/** The file system calls the store needs, so tests can check the order of writes. */
export interface FileSystemPort {
  makeDirectory(path: string): Promise<void>;
  writeFile(path: string, content: string): Promise<void>;
  renameFile(from: string, to: string): Promise<void>;
  /** Rejects with an error whose `code` is `ENOENT` when the file does not exist. */
  readFile(path: string): Promise<string>;
}

/** Folder of the logs, relative to the checkout root; git-ignored. */
export const GATE_DIRECTORY = ".verify-gate";
const LOG_DIRECTORY = `${GATE_DIRECTORY}/logs`;
/** Folder of the stamps inside the git common directory, so every worktree sees them. */
const STAMP_DIRECTORY = "verify-gate/stamps";
const LOG_NAME_PATTERN = /^[A-Za-z0-9._-]+$/;

/** Raised for a tree hash or log name that could point outside the gate folders. */
export class GateStoreError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "GateStoreError";
  }
}

function isMissingFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

function stampPath(commonDir: string, treeHash: string): string {
  if (!isObjectId(treeHash)) {
    throw new GateStoreError(`not a tree hash: ${treeHash}`);
  }
  return posix.join(commonDir, STAMP_DIRECTORY, `${treeHash}.json`);
}

/**
 * Stamps in `<git common dir>/verify-gate/stamps/<tree hash>.json` (shared by all worktrees) and
 * logs in `<root>/.verify-gate/logs/` (per checkout).
 *
 * @param tempSuffix - A value that is unique per call (process id and a random id), so two gate
 * runs in the same checkout never write the same temporary file.
 */
export function createStampStore(
  fileSystem: FileSystemPort,
  root: string,
  commonDir: string,
  tempSuffix: () => string,
): StampStore {
  return {
    read: async (treeHash: string): Promise<string | undefined> => {
      try {
        return await fileSystem.readFile(stampPath(commonDir, treeHash));
      } catch (error: unknown) {
        // A tree without a stamp is the normal "not tested yet" case; anything else is rethrown.
        if (isMissingFile(error)) {
          return undefined;
        }
        throw error;
      }
    },
    write: async (treeHash: string, content: string): Promise<void> => {
      const target = stampPath(commonDir, treeHash);
      const temporary = `${target}.${tempSuffix()}.tmp`;
      await fileSystem.makeDirectory(posix.join(commonDir, STAMP_DIRECTORY));
      await fileSystem.writeFile(temporary, content);
      await fileSystem.renameFile(temporary, target);
    },
    writeLog: async (fileName: string, content: string): Promise<string> => {
      if (!LOG_NAME_PATTERN.test(fileName)) {
        throw new GateStoreError(`not a log file name: ${fileName}`);
      }
      await fileSystem.makeDirectory(posix.join(root, LOG_DIRECTORY));
      await fileSystem.writeFile(posix.join(root, LOG_DIRECTORY, fileName), content);
      return posix.join(LOG_DIRECTORY, fileName);
    },
  };
}
