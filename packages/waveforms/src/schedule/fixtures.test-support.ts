import { PatientRhythmSchema } from "@openresus/protocol";
import type { GeneratorParamValue, PatientRhythm } from "@openresus/protocol";

/**
 * Test fixtures: rhythm descriptors as the catalogue states them. The values
 * repeat the catalogue data of `packages/physiology/data/rhythms`; the
 * waveform engine may not depend on that package, so the numbers are
 * copied. These helpers are not exported from the package entry.
 */

/** Fixed seed of the fixtures (TE-04). */
export const FIXTURE_SEED = 20_261_011;

/** Parameters of a generator as a rhythm descriptor carries them. */
export type FixtureParams = Readonly<Record<string, GeneratorParamValue>>;

/** One catalogue-like rhythm. */
export interface RhythmFixture {
  /** Name of the case in test titles. */
  readonly name: string;
  readonly generatorId: string;
  readonly params: FixtureParams;
  readonly rateBpm: number | null;
  /** The rate range of the catalogue entry; the rate itself when the entry has no range. */
  readonly rateRange: RateRange;
}

/** Lowest and highest rate of a catalogue entry in beats per minute. */
export interface RateRange {
  readonly minBpm: number;
  readonly maxBpm: number;
}

/** Options of {@link makeRhythm}. */
export interface MakeRhythmOptions {
  readonly generatorId: string;
  readonly params: FixtureParams;
  readonly rateBpm: number | null;
  readonly seed?: number;
  readonly startedAtMs?: number;
}

/** One catalogue-like rhythm for every beat-based generator. */
export const BEAT_FIXTURES: readonly RhythmFixture[] = [
  {
    name: "sinus",
    generatorId: "sinus",
    params: { prMs: 160, qrsMs: 90, rateVariability: 0.02, morphology: "normal" },
    rateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  },
  {
    name: "bundle branch block",
    generatorId: "sinus",
    params: { prMs: 160, qrsMs: 140, rateVariability: 0.02, morphology: "bundle-branch-block" },
    rateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  },
  {
    name: "atrial fibrillation",
    generatorId: "atrial-fibrillation",
    params: { qrsMs: 90, rateVariability: 0.2 },
    rateBpm: 110,
    rateRange: { minBpm: 60, maxBpm: 180 },
  },
  {
    name: "atrial flutter 2:1",
    generatorId: "atrial-flutter",
    params: { qrsMs: 90, atrialRateBpm: 300, conductionRatio: 2 },
    rateBpm: 150,
    rateRange: { minBpm: 75, maxBpm: 150 },
  },
  {
    name: "svt",
    generatorId: "svt",
    params: { qrsMs: 80, rateVariability: 0 },
    rateBpm: 180,
    rateRange: { minBpm: 150, maxBpm: 250 },
  },
  {
    name: "junctional",
    generatorId: "junctional",
    params: { qrsMs: 90, rateVariability: 0.02, pWave: "inverted" },
    rateBpm: 50,
    rateRange: { minBpm: 40, maxBpm: 60 },
  },
  {
    name: "first-degree block",
    generatorId: "av-block-1",
    params: { prMs: 240, qrsMs: 90, rateVariability: 0.02 },
    rateBpm: 80,
    rateRange: { minBpm: 60, maxBpm: 100 },
  },
  {
    name: "mobitz I",
    generatorId: "wenckebach",
    params: { prStartMs: 160, prIncrementMs: 40, pWavesPerCycle: 4, qrsMs: 90 },
    rateBpm: 60,
    rateRange: { minBpm: 40, maxBpm: 100 },
  },
  {
    name: "mobitz II",
    generatorId: "mobitz-2",
    params: { prMs: 200, pWavesPerCycle: 3, qrsMs: 120 },
    rateBpm: 60,
    rateRange: { minBpm: 40, maxBpm: 100 },
  },
  {
    name: "third-degree block",
    generatorId: "av-block-3",
    params: { atrialRateBpm: 75, qrsMs: 120 },
    rateBpm: 40,
    rateRange: { minBpm: 20, maxBpm: 60 },
  },
  {
    name: "ventricular tachycardia",
    generatorId: "ventricular",
    params: { qrsMs: 180, rateVariability: 0 },
    rateBpm: 180,
    rateRange: { minBpm: 100, maxBpm: 250 },
  },
  {
    name: "idioventricular",
    generatorId: "ventricular",
    params: { qrsMs: 160, rateVariability: 0.02 },
    rateBpm: 30,
    rateRange: { minBpm: 20, maxBpm: 40 },
  },
  {
    name: "polymorphic vt",
    generatorId: "polymorphic-vt",
    params: { qrsMs: 180, twistCycleBeats: 10 },
    rateBpm: 220,
    rateRange: { minBpm: 150, maxBpm: 300 },
  },
  {
    name: "paced",
    generatorId: "paced",
    params: { qrsMs: 160 },
    rateBpm: 60,
    rateRange: { minBpm: 40, maxBpm: 170 },
  },
];

/** One catalogue-like rhythm for every continuous generator. */
export const CONTINUOUS_FIXTURES: readonly RhythmFixture[] = [
  {
    name: "vf",
    generatorId: "fibrillation",
    params: { amplitudeMv: 0.5 },
    rateBpm: 300,
    rateRange: { minBpm: 150, maxBpm: 300 },
  },
  {
    name: "asystole",
    generatorId: "asystole",
    params: {},
    rateBpm: null,
    rateRange: { minBpm: 0, maxBpm: 0 },
  },
];

/**
 * Builds a rhythm descriptor and validates it with the protocol schema.
 *
 * @param options - Generator, rate and optionally seed and start.
 * @returns A fresh rhythm.
 */
export function makeRhythm(options: MakeRhythmOptions): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: "fixture",
    category: "perfusing",
    generator: { id: options.generatorId, params: options.params },
    rateBpm: options.rateBpm,
    amplitudeMv: 1,
    seed: options.seed ?? FIXTURE_SEED,
    startedAtMs: options.startedAtMs ?? 0,
    shockAdvisory: { peakToPeakMv: 1, rateBpm: options.rateBpm ?? 0, qrsMs: 90, pulseless: false },
  });
}

/**
 * Builds the rhythm of a fixture.
 *
 * @param fixture - The catalogue-like rhythm.
 * @param seed - Seed; the fixture seed when omitted.
 * @param startedAtMs - Start of the rhythm; 0 when omitted.
 */
export function rhythmOf(
  fixture: RhythmFixture,
  seed?: number,
  startedAtMs?: number,
): PatientRhythm {
  return makeRhythm({
    generatorId: fixture.generatorId,
    params: fixture.params,
    rateBpm: fixture.rateBpm,
    ...(seed === undefined ? {} : { seed }),
    ...(startedAtMs === undefined ? {} : { startedAtMs }),
  });
}
