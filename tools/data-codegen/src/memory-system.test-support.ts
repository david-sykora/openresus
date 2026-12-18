import type { SystemAccess } from "./system.js";

/** System access over an in-memory file map, with the files the command wrote. */
export interface MemorySystem extends SystemAccess {
  /** Current content of every file by repository-relative path. */
  readonly files: ReadonlyMap<string, string>;
}

function childrenOf(paths: Iterable<string>, directory: string): readonly string[][] {
  const prefix = `${directory}/`;
  return [...paths]
    .filter((path) => path.startsWith(prefix))
    .map((path) => path.slice(prefix.length).split("/"));
}

/**
 * Creates system access over files held in memory, for tests of the commands.
 *
 * @param initial - Repository-relative path to content.
 * @returns A system whose `files` shows what exists, including written files.
 */
export function createMemorySystem(initial: Readonly<Record<string, string>>): MemorySystem {
  const files = new Map(Object.entries(initial));
  return {
    files,
    listFiles: (directory) =>
      childrenOf(files.keys(), directory)
        .filter((parts) => parts.length === 1)
        .map((parts) => parts.join("/"))
        .sort(),
    listDirectories: (directory) =>
      [
        ...new Set(
          childrenOf(files.keys(), directory)
            .filter((parts) => parts.length > 1)
            .map((parts) => parts[0] ?? ""),
        ),
      ].sort(),
    readTextFile: (path) => files.get(path),
    writeTextFile: (path, text): void => {
      files.set(path, text);
    },
  };
}
