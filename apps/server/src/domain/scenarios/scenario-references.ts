import type { RhythmCatalogue } from "@openresus/physiology";
import { NUMERIC_VITAL_SHAPE } from "@openresus/protocol";
import type { ScenarioReferences } from "@openresus/scenario-engine";

/**
 * The rhythm ids and vital names an imported scenario may use (SI-04), and the rhythms with a pulse
 * for its warnings: the same references the data codegen validates the built-in scenarios against,
 * built once from the patient model.
 *
 * @param catalogue - The rhythm catalogue of the patient model.
 * @returns The references of the validator.
 */
export function scenarioReferencesOf(catalogue: RhythmCatalogue): ScenarioReferences {
  return {
    rhythmIds: catalogue.rhythms.map((rhythm) => rhythm.id),
    vitalNames: Object.keys(NUMERIC_VITAL_SHAPE),
    perfusingRhythmIds: catalogue.rhythms
      .filter((rhythm) => rhythm.category === "perfusing")
      .map((rhythm) => rhythm.id),
  };
}
