import type { SystemAccess } from "./system.js";

/** System access over an in-memory file map, with the files the command wrote. */
export interface MemorySystem extends SystemAccess {
  /** Current content of every file by repository-relative path. */
  readonly files: ReadonlyMap<string, string | Uint8Array>;
}

/**
 * Creates system access over files held in memory, for tests of the commands.
 *
 * @param initial - Repository-relative path to content.
 * @returns A system whose `files` shows what exists, including written files.
 */
export function createMemorySystem(initial: Readonly<Record<string, string>>): MemorySystem {
  const files = new Map<string, string | Uint8Array>(Object.entries(initial));
  return {
    files,
    listFiles: (directory): readonly string[] => {
      const prefix = `${directory}/`;
      return [...files.keys()]
        .filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
        .map((path) => path.slice(prefix.length))
        .sort();
    },
    readTextFile: (path): string | undefined => {
      const content = files.get(path);
      return typeof content === "string" ? content : undefined;
    },
    readBinaryFile: (path): Uint8Array | undefined => {
      const content = files.get(path);
      return typeof content === "string" ? new TextEncoder().encode(content) : content;
    },
    writeFile: (path, content): void => {
      files.set(path, content);
    },
  };
}
