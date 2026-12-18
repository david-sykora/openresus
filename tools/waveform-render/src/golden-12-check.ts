import type { EcgPathology } from "@openresus/protocol";
import { ECG_LEADS } from "@openresus/waveforms";

import { ORPHAN_GOLDEN_HINT, folderExtraProblems } from "./folder-extras.js";
import {
  GOLDEN_12_DIRECTORY,
  GOLDEN_12_PATHOLOGY_FILES,
  GOLDEN_12_RHYTHM_IDS,
  Golden12FileSchema,
  createGolden12,
  golden12Path,
  golden12PathologyOf,
  golden12PathologyPath,
  leadOfGolden12,
} from "./golden-12.js";
import { rhythmById } from "./rhythms.js";

import type { Golden12File } from "./golden-12.js";
import type { SystemAccess } from "./system.js";

/** Largest difference of a stored sample from the generator that still counts as unchanged, in millivolts. */
export const GOLDEN_12_TOLERANCE = 1e-4;

function worstDifference(stored: Golden12File, drawn: Golden12File): number {
  return Math.max(
    ...ECG_LEADS.flatMap((lead) => {
      const storedSamples = leadOfGolden12(stored, lead);
      return leadOfGolden12(drawn, lead).map((value, index) =>
        Math.abs(value - (storedSamples.at(index) ?? Infinity)),
      );
    }),
  );
}

/** What a golden file must describe besides its samples: the catalogue rhythm and, where the plan has one, the pathology. */
interface Golden12Plan {
  readonly path: string;
  readonly rhythmId: string;
  readonly pathology?: EcgPathology;
}

function fileProblem(system: SystemAccess, plan: Golden12Plan): string | undefined {
  const { path, rhythmId } = plan;
  const text = system.readTextFile(path);
  if (text === undefined) {
    return `${path}: missing; run \`pnpm waveforms:golden\``;
  }
  const parsed = Golden12FileSchema.safeParse(JSON.parse(text));
  if (!parsed.success) {
    return `${path}: not a 12-lead golden file; run \`pnpm waveforms:golden\``;
  }
  if (JSON.stringify(parsed.data.rhythm) !== JSON.stringify(rhythmById(rhythmId, 0))) {
    return `${path}: describes another rhythm than the catalogue; run \`pnpm waveforms:golden\``;
  }
  if (
    plan.pathology !== undefined &&
    JSON.stringify(parsed.data.pathology) !== JSON.stringify(plan.pathology)
  ) {
    return `${path}: describes another pathology than the plan; run \`pnpm waveforms:golden\``;
  }
  const worst = worstDifference(
    parsed.data,
    createGolden12(parsed.data.rhythm, parsed.data.pathology),
  );
  return worst > GOLDEN_12_TOLERANCE
    ? `${path}: differs from the generator by ${worst.toExponential(2)}; run \`pnpm waveforms:golden\``
    : undefined;
}

/**
 * Checks the 12-lead golden files against the catalogue and the generator: every listed rhythm
 * and every listed rhythm with a pathology has one, it describes the catalogue's rhythm (and, for
 * a file with a pathology, the planned pathology) and every sample of every lead is within
 * {@link GOLDEN_12_TOLERANCE} of what the generator draws now; the folder holds no other file.
 *
 * @param system - File access.
 * @returns One line per problem; empty when the files are current.
 */
export function findGolden12Problems(system: SystemAccess): readonly string[] {
  const plans: readonly Golden12Plan[] = [
    ...GOLDEN_12_RHYTHM_IDS.map((id) => ({ path: golden12Path(id), rhythmId: id })),
    ...GOLDEN_12_PATHOLOGY_FILES.map((file) => ({
      path: golden12PathologyPath(file),
      rhythmId: file.rhythmId,
      pathology: golden12PathologyOf(file),
    })),
  ];
  return [
    ...plans.flatMap((plan) => {
      const problem = fileProblem(system, plan);
      return problem === undefined ? [] : [problem];
    }),
    ...folderExtraProblems(
      system,
      GOLDEN_12_DIRECTORY,
      plans.map((plan) => plan.path),
      ORPHAN_GOLDEN_HINT,
    ),
  ];
}
