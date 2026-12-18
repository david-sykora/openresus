import { folderExtraProblems } from "./folder-extras.js";
import { decodePng, imageFingerprint } from "./png-decoder.js";

import type { FigureSet } from "./figure-sets.js";
import type { PlannedFigure } from "./figures.js";
import type { SystemAccess } from "./system.js";

/** The command that writes the figures, named in every problem. */
const FIX = "run `pnpm waveforms:figures`";

/**
 * Compares the folders of the figure sets with the table by file name: a planned figure that is
 * missing and a file that no set plans (an orphan) are problems. Nothing is drawn.
 *
 * @param system - File access.
 * @param sets - The figure sets.
 * @returns One line per problem; empty when every folder holds exactly its planned figures.
 */
export function findFigureListProblems(
  system: SystemAccess,
  sets: readonly FigureSet[],
): readonly string[] {
  return sets.flatMap((set) => {
    const paths = set.figures.map((figure) => `${set.directory}/${figure.fileName}`);
    const present = new Set(system.listFiles(set.directory));
    return [
      ...set.figures
        .filter((figure) => !present.has(figure.fileName))
        .map((figure) => `${set.directory}/${figure.fileName}: missing; ${FIX}`),
      ...folderExtraProblems(
        system,
        set.directory,
        paths,
        `delete it, or add it to the table of figure-sets.ts and ${FIX}`,
      ),
    ];
  });
}

/**
 * Compares one committed figure with what the tool draws now by the decoded pixels, not by the
 * bytes of the file: the compressed bytes depend on the zlib build of the machine that wrote them.
 *
 * @param system - File access.
 * @param directory - The folder of the figure, relative to the repository root.
 * @param figure - The planned figure.
 * @returns The problem, or `undefined` when the file has the pixels the tool draws now.
 */
export function figurePixelProblem(
  system: SystemAccess,
  directory: string,
  figure: PlannedFigure,
): string | undefined {
  const path = `${directory}/${figure.fileName}`;
  const bytes = system.readBinaryFile(path);
  if (bytes === undefined) {
    return `${path}: missing; ${FIX}`;
  }
  let committed: string;
  try {
    committed = imageFingerprint(decodePng(bytes));
  } catch (error: unknown) {
    // A file the decoder refuses is reported as a problem of that file; the check goes on.
    return `${path}: ${error instanceof Error ? error.message : String(error)}; ${FIX}`;
  }
  return committed === imageFingerprint(figure.draw())
    ? undefined
    : `${path}: its pixels differ from what the tool draws now; ${FIX}`;
}
