import type { CheckSystem } from "./check.js";

/** A tree held in memory: path to text. */
export type MemoryTree = Readonly<Record<string, string>>;

/** `CheckSystem` over an in-memory tree; every key is a tracked file. */
export function memoryCheckSystem(tree: MemoryTree): CheckSystem {
  const files = new Map(Object.entries(tree));
  return {
    listFiles: (): readonly string[] => [...files.keys()],
    readTextFile: (path: string): string | undefined => files.get(path),
  };
}
