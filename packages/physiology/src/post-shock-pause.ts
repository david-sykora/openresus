import type { RhythmId, ShockOutcome } from "@openresus/protocol";

import type { PatientCatalogue } from "./catalogue.js";

/**
 * Length of the isoelectric pause after a shock that changes the rhythm, in milliseconds (2 s).
 * The patient shows asystole for this long before the outcome of the shock. This is a model
 * default of the simulator.
 */
export const POST_SHOCK_ISOELECTRIC_PAUSE_MS = 2000;

/**
 * Tells whether a shock outcome changes the rhythm of the patient, which is the case in which the
 * isoelectric pause comes first. `unchanged` never changes it; a `rhythm` changes it when
 * its rhythm id differs from the current one (a new rate alone is not a change); a `preset`
 * changes it when the preset has a rhythm whose id differs from the current one. A preset without
 * a rhythm (`worsening`, `improving`) and a preset the catalogue does not know do not change it.
 *
 * @param currentRhythmId - The id of the rhythm the patient has now.
 * @param outcome - The outcome the shock applies.
 * @param catalogue - Where the rhythm of a preset is looked up.
 * @returns `true` when the outcome leaves the patient with another rhythm id.
 */
export function isRhythmChanging(
  currentRhythmId: RhythmId,
  outcome: ShockOutcome,
  catalogue: PatientCatalogue,
): boolean {
  switch (outcome.kind) {
    case "unchanged":
      return false;
    case "rhythm":
      return outcome.rhythmId !== currentRhythmId;
    case "preset": {
      const rhythmId = catalogue.preset(outcome.presetId)?.rhythmId;
      return rhythmId !== undefined && rhythmId !== currentRhythmId;
    }
  }
}
