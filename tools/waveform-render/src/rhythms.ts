import { createPatientCatalogue } from "@openresus/physiology";
import type { CatalogueRhythm } from "@openresus/physiology";
import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

/** Seed of every rhythm of the strips and the golden files. */
export const RENDER_SEED = 20_261_011;

/** Length of a strip and of a golden file in milliseconds. */
export const STRIP_DURATION_MS = 10_000;

/**
 * The rhythm of the patient for a catalogue entry, at the catalogue's default
 * rate and amplitude, the same way the patient model builds it.
 *
 * @param definition - The catalogue entry.
 * @param startedAtMs - Session time at which the rhythm starts.
 * @returns The validated rhythm.
 */
export function patientRhythmOf(definition: CatalogueRhythm, startedAtMs: number): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: definition.id,
    category: definition.category,
    generator: definition.generator,
    rateBpm: definition.defaultRateBpm,
    amplitudeMv: definition.defaultAmplitudeMv,
    seed: RENDER_SEED,
    startedAtMs,
    shockAdvisory: definition.shockAdvisory,
  });
}

/**
 * Every catalogue rhythm as the patient rhythm that starts at session time 0.
 *
 * @returns The rhythms in catalogue order.
 */
export function catalogueRhythms(): readonly PatientRhythm[] {
  return createPatientCatalogue().rhythms.map((definition) => patientRhythmOf(definition, 0));
}

/**
 * One catalogue rhythm as the patient rhythm.
 *
 * @param id - Catalogue key.
 * @param startedAtMs - Session time at which the rhythm starts.
 * @returns The rhythm.
 * @throws {Error} When the catalogue has no such rhythm.
 */
export function rhythmById(id: string, startedAtMs: number): PatientRhythm {
  const definition = createPatientCatalogue().rhythms.find((entry) => entry.id === id);
  if (definition === undefined) {
    throw new Error(`The catalogue has no rhythm ${id}`);
  }
  return patientRhythmOf(definition, startedAtMs);
}

/**
 * The keys of the catalogue rhythms.
 *
 * @returns The ids in catalogue order.
 */
export function catalogueRhythmIds(): readonly string[] {
  return createPatientCatalogue().rhythms.map((definition) => String(definition.id));
}
