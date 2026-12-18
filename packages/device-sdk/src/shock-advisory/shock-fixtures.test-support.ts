import { NO_ECG_PATHOLOGY, PatientRhythmSchema, PatientSnapshotSchema } from "@openresus/protocol";
import type { Flags, PatientRhythm, PatientSnapshot } from "@openresus/protocol";

import { CATALOGUE_FIXTURES } from "./catalogue-fixtures.test-support.js";

import type { RhythmFixture } from "./catalogue-fixtures.test-support.js";

export { CATALOGUE_FIXTURES };
export type { RhythmFixture };

/** What a test can change in the patient of the decision table. */
export interface PatientOverrides {
  readonly flags?: Partial<Flags>;
  readonly rhythm: PatientRhythm;
}

/**
 * A monitored adult with the given rhythm: pads and probe attached, a 5-wire cable with no
 * electrode off (test data of the decision table).
 *
 * @param overrides - The rhythm and the flags to change.
 * @returns A valid patient snapshot.
 */
export function patientWith(overrides: PatientOverrides): PatientSnapshot {
  return PatientSnapshotSchema.parse({
    seq: 1,
    sessionTimeMs: 12_500,
    rhythm: overrides.rhythm,
    vitals: {
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      mean: 93,
      etco2: 38,
      rr: 16,
      temperatureC: 36.8,
      perfusionIndex: 4.5,
      cohb: 1,
      methb: 0.5,
    },
    attachments: {
      pads: true,
      spo2Probe: true,
      nibpCuff: false,
      co2Line: false,
      tempProbe: false,
      ecgLeads: { set: "limb5", off: [] },
    },
    flags: {
      cprInProgress: false,
      cprQuality: 0,
      motion: false,
      ecgNoise: false,
      forceMeasurable: false,
      pulsePresent: true,
      pacingCaptured: false,
      ...overrides.flags,
    },
    pacingResponse: {
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    },
    ecgPathology: NO_ECG_PATHOLOGY,
    respiration: { seed: 987_654_321, startedAtMs: 4_000 },
  });
}

/**
 * Makes a rhythm from a fixture.
 *
 * @param fixture - The catalogue data of the rhythm.
 * @param params - Parameters of the waveform generator.
 * @returns A valid patient rhythm.
 */
export function rhythmOfFixture(
  fixture: RhythmFixture,
  params: Readonly<Record<string, number | string | boolean>> = {},
): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: fixture.id,
    category: fixture.category,
    generator: { id: fixture.generatorId, params },
    rateBpm: fixture.rateBpm === 0 ? null : fixture.rateBpm,
    amplitudeMv: fixture.peakToPeakMv,
    seed: 1_234_567_890,
    startedAtMs: 12_000,
    shockAdvisory: {
      peakToPeakMv: fixture.peakToPeakMv,
      rateBpm: fixture.rateBpm,
      qrsMs: fixture.qrsMs,
      pulseless: fixture.pulseless,
    },
  });
}

/**
 * Finds a fixture of the catalogue.
 *
 * @param id - The rhythm ID.
 * @returns The fixture.
 * @throws {Error} When the catalogue has no such rhythm.
 */
export function fixtureOf(id: string): RhythmFixture {
  const fixture = CATALOGUE_FIXTURES.find((entry) => entry.id === id);
  if (fixture === undefined) {
    throw new Error(`No fixture for the rhythm ${id}`);
  }
  return fixture;
}

/**
 * A patient with a rhythm of the catalogue and the pulse that goes with it.
 *
 * @param id - The rhythm ID.
 * @returns The patient snapshot.
 */
export function patientInRhythm(id: string): PatientSnapshot {
  const fixture = fixtureOf(id);
  return patientWith({
    rhythm: rhythmOfFixture(fixture),
    flags: { pulsePresent: !fixture.pulseless },
  });
}
