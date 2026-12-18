import type { SystemAccess } from "./system.js";

/** What to do about a golden file that no plan writes. */
export const ORPHAN_GOLDEN_HINT =
  "delete it (its rhythm or case is gone), or add it to the plan and run `pnpm waveforms:golden`";

/**
 * The files of a folder that no plan writes, for example the golden file of a rhythm that was
 * removed from the catalogue, so that a check can report them instead of keeping them silently.
 *
 * @param system - File access.
 * @param directory - The folder, relative to the repository root.
 * @param plannedPaths - The repository-relative paths the plan writes into that folder.
 * @param hint - What to do about such a file, appended to every line.
 * @returns One line per file of the folder that is not planned, sorted by name.
 */
export function folderExtraProblems(
  system: SystemAccess,
  directory: string,
  plannedPaths: Iterable<string>,
  hint: string,
): readonly string[] {
  const planned = new Set(plannedPaths);
  return system
    .listFiles(directory)
    .map((name) => `${directory}/${name}`)
    .filter((path) => !planned.has(path))
    .map((path) => `${path}: not in the plan; ${hint}`);
}
