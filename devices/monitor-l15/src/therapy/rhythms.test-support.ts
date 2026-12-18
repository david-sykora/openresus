import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm, PatientSnapshot } from "@openresus/protocol";

import { patientWith } from "../screen/patient.test-support.js";

/** What a catalogue entry says about a rhythm for the shock advisory analysis (test data of the decision table). */
export interface RhythmFixture {
  readonly id: string;
  readonly category: "perfusing" | "nonPerfusing";
  readonly generatorId: string;
  readonly peakToPeakMv: number;
  readonly rateBpm: number;
  readonly qrsMs: number;
  readonly pulseless: boolean;
}

/** The 23 rhythms of the catalogue with their shock advisory descriptors (`packages/physiology/data/rhythms`). */
export const CATALOGUE_FIXTURES: readonly RhythmFixture[] = [
  {
    id: "sinus",
    category: "perfusing",
    generatorId: "sinus",
    peakToPeakMv: 1,
    rateBpm: 80,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "sinus-bradycardia",
    category: "perfusing",
    generatorId: "sinus",
    peakToPeakMv: 1,
    rateBpm: 50,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "sinus-tachycardia",
    category: "perfusing",
    generatorId: "sinus",
    peakToPeakMv: 1,
    rateBpm: 120,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "atrial-fibrillation",
    category: "perfusing",
    generatorId: "atrial-fibrillation",
    peakToPeakMv: 1,
    rateBpm: 110,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "atrial-flutter",
    category: "perfusing",
    generatorId: "atrial-flutter",
    peakToPeakMv: 1,
    rateBpm: 150,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "svt",
    category: "perfusing",
    generatorId: "svt",
    peakToPeakMv: 1,
    rateBpm: 180,
    qrsMs: 80,
    pulseless: false,
  },
  {
    id: "junctional",
    category: "perfusing",
    generatorId: "junctional",
    peakToPeakMv: 1,
    rateBpm: 50,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "vt-pulse",
    category: "perfusing",
    generatorId: "ventricular",
    peakToPeakMv: 1,
    rateBpm: 150,
    qrsMs: 160,
    pulseless: false,
  },
  {
    id: "vt-pulseless",
    category: "nonPerfusing",
    generatorId: "ventricular",
    peakToPeakMv: 1,
    rateBpm: 180,
    qrsMs: 180,
    pulseless: true,
  },
  {
    id: "polymorphic-vt",
    category: "nonPerfusing",
    generatorId: "polymorphic-vt",
    peakToPeakMv: 1,
    rateBpm: 220,
    qrsMs: 180,
    pulseless: true,
  },
  {
    id: "vf",
    category: "nonPerfusing",
    generatorId: "fibrillation",
    peakToPeakMv: 0.5,
    rateBpm: 300,
    qrsMs: 0,
    pulseless: true,
  },
  {
    id: "vf-coarse",
    category: "nonPerfusing",
    generatorId: "fibrillation",
    peakToPeakMv: 0.8,
    rateBpm: 300,
    qrsMs: 0,
    pulseless: true,
  },
  {
    id: "vf-fine",
    category: "nonPerfusing",
    generatorId: "fibrillation",
    peakToPeakMv: 0.15,
    rateBpm: 300,
    qrsMs: 0,
    pulseless: true,
  },
  {
    id: "idioventricular",
    category: "perfusing",
    generatorId: "ventricular",
    peakToPeakMv: 1,
    rateBpm: 30,
    qrsMs: 160,
    pulseless: false,
  },
  {
    id: "bundle-branch-block",
    category: "perfusing",
    generatorId: "sinus",
    peakToPeakMv: 1,
    rateBpm: 80,
    qrsMs: 140,
    pulseless: false,
  },
  {
    id: "right-bundle-branch-block",
    category: "perfusing",
    generatorId: "sinus",
    peakToPeakMv: 1,
    rateBpm: 80,
    qrsMs: 130,
    pulseless: false,
  },
  {
    id: "av-block-1",
    category: "perfusing",
    generatorId: "av-block-1",
    peakToPeakMv: 1,
    rateBpm: 80,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "av-block-2-mobitz-1",
    category: "perfusing",
    generatorId: "wenckebach",
    peakToPeakMv: 1,
    rateBpm: 60,
    qrsMs: 90,
    pulseless: false,
  },
  {
    id: "av-block-2-mobitz-2",
    category: "perfusing",
    generatorId: "mobitz-2",
    peakToPeakMv: 1,
    rateBpm: 60,
    qrsMs: 120,
    pulseless: false,
  },
  {
    id: "av-block-3",
    category: "perfusing",
    generatorId: "av-block-3",
    peakToPeakMv: 1,
    rateBpm: 40,
    qrsMs: 120,
    pulseless: false,
  },
  {
    id: "asystole",
    category: "nonPerfusing",
    generatorId: "asystole",
    peakToPeakMv: 0,
    rateBpm: 0,
    qrsMs: 0,
    pulseless: true,
  },
  {
    id: "pea",
    category: "nonPerfusing",
    generatorId: "sinus",
    peakToPeakMv: 1,
    rateBpm: 80,
    qrsMs: 90,
    pulseless: true,
  },
  {
    id: "paced",
    category: "perfusing",
    generatorId: "paced",
    peakToPeakMv: 1,
    rateBpm: 60,
    qrsMs: 160,
    pulseless: false,
  },
];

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
