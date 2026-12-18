import { ORPHAN_GOLDEN_HINT, folderExtraProblems } from "./folder-extras.js";
import { GOLDEN_DIRECTORY, GoldenFileSchema, createGolden, goldenPath } from "./golden.js";
import { catalogueRhythms } from "./rhythms.js";

import type { SystemAccess } from "./system.js";

/** Largest difference of a stored sample from the generator that still counts as unchanged. */
export const GOLDEN_TOLERANCE = 1e-6;

function fileProblem(system: SystemAccess, rhythmId: string): string | undefined {
  const path = goldenPath(rhythmId);
  const text = system.readTextFile(path);
  if (text === undefined) {
    return `${path}: missing; run \`pnpm waveforms:golden\``;
  }
  const parsed = GoldenFileSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    return `${path}: not a golden file; run \`pnpm waveforms:golden\``;
  }
  const expected = createGolden(parsed.data.rhythm);
  const worst = expected.samples.reduce(
    (largest, value, index) =>
      Math.max(largest, Math.abs(value - (parsed.data.samples.at(index) ?? Infinity))),
    0,
  );
  return worst > GOLDEN_TOLERANCE
    ? `${path}: differs from the generator by ${worst.toExponential(2)}; run \`pnpm waveforms:golden\``
    : undefined;
}

function rhythmProblem(
  system: SystemAccess,
  rhythmId: string,
  rhythmJson: string,
): string | undefined {
  const text = system.readTextFile(goldenPath(rhythmId));
  if (text === undefined) {
    return undefined;
  }
  const parsed = GoldenFileSchema.safeParse(JSON.parse(text));
  return parsed.success && JSON.stringify(parsed.data.rhythm) !== rhythmJson
    ? `${goldenPath(rhythmId)}: describes another rhythm than the catalogue; run \`pnpm waveforms:golden\``
    : undefined;
}

/**
 * Checks the golden files against the catalogue and the generator: every
 * catalogue rhythm has one, it describes the catalogue's rhythm and its
 * samples are within {@link GOLDEN_TOLERANCE} of what the generator draws now;
 * the folder holds no other file (for example of a rhythm removed from the catalogue).
 *
 * @param system - File access.
 * @returns One line per problem; empty when the golden files are current.
 */
export function findGoldenProblems(system: SystemAccess): readonly string[] {
  const rhythms = catalogueRhythms();
  return [
    ...rhythms.flatMap((rhythm) =>
      [
        fileProblem(system, rhythm.id),
        rhythmProblem(system, rhythm.id, JSON.stringify(rhythm)),
      ].filter((problem): problem is string => problem !== undefined),
    ),
    ...folderExtraProblems(
      system,
      GOLDEN_DIRECTORY,
      rhythms.map((rhythm) => goldenPath(rhythm.id)),
      ORPHAN_GOLDEN_HINT,
    ),
  ];
}
