import { MAX_ECG_AMPLITUDE_MV } from "@openresus/protocol";
import type {
  PartialNumericVitals,
  PatientRhythm,
  SessionTimeMs,
  ShockAdvisoryDescriptor,
  WaveformGenerator,
} from "@openresus/protocol";

import type { RhythmDefinition } from "./catalogue.js";

/** Rate and amplitude a command may set instead of the catalogue defaults. */
export interface RhythmOptions {
  /** Rate in beats per minute (bpm); the catalogue default when absent. */
  readonly rateBpm?: number | undefined;
  /** Amplitude in millivolts (mV); the catalogue default when absent. */
  readonly amplitudeMv?: number | undefined;
}

/**
 * The shock advisory descriptor of a rhythm that runs at a commanded rate and
 * amplitude. Its `rateBpm` is the effective rate (the catalogue value stays
 * for a rhythm without a rate) and its `peakToPeakMv` scales with the
 * effective amplitude relative to the catalogue's default amplitude, up to the
 * largest amplitude of the protocol. The catalogue value stays when the
 * amplitude is the default or the default amplitude is 0 (nothing to scale).
 *
 * @param definition - The catalogue entry.
 * @param rateBpm - The effective rate, or `null` for a rhythm without a rate.
 * @param amplitudeMv - The effective amplitude in millivolts (mV).
 * @returns The descriptor.
 */
function followCommand(
  definition: RhythmDefinition,
  rateBpm: number | null,
  amplitudeMv: number,
): ShockAdvisoryDescriptor {
  const catalogue = definition.shockAdvisory;
  const scales = definition.defaultAmplitudeMv > 0 && amplitudeMv !== definition.defaultAmplitudeMv;
  const scaledPeak = (catalogue.peakToPeakMv * amplitudeMv) / definition.defaultAmplitudeMv;
  return {
    ...catalogue,
    rateBpm: rateBpm ?? catalogue.rateBpm,
    peakToPeakMv: scales ? Math.min(scaledPeak, MAX_ECG_AMPLITUDE_MV) : catalogue.peakToPeakMv,
  };
}

/** Rate up to which a sinus rhythm keeps the PR interval of its catalogue entry. */
export const PR_SHORTENING_FROM_BPM = 120;

/** Rate at which the PR interval of a sinus rhythm reaches {@link SHORTEST_PR_MS}. */
export const SHORTEST_PR_AT_BPM = 180;

/** Shortest PR interval of a fast sinus rhythm, in milliseconds. */
export const SHORTEST_PR_MS = 80;

/**
 * The PR interval of a sinus rhythm at a rate. The PR interval shortens with the rate, so the P
 * wave of a fast sinus rhythm keeps its own peak before the QRS and does not merge with the T wave
 * of the beat before (a sinus tachycardia of a child stays distinguishable from an SVT): the
 * catalogue value up to {@link PR_SHORTENING_FROM_BPM}, then a straight line to
 * {@link SHORTEST_PR_MS} at {@link SHORTEST_PR_AT_BPM}, which also holds above it. A catalogue
 * value already at or below the shortest one stays.
 *
 * @param catalogueMs - The PR interval of the catalogue entry.
 * @param rateBpm - The effective rate.
 * @returns The PR interval in whole milliseconds.
 */
export function sinusPrMs(catalogueMs: number, rateBpm: number): number {
  if (rateBpm <= PR_SHORTENING_FROM_BPM || catalogueMs <= SHORTEST_PR_MS) {
    return catalogueMs;
  }
  const span = SHORTEST_PR_AT_BPM - PR_SHORTENING_FROM_BPM;
  const share = Math.min(rateBpm - PR_SHORTENING_FROM_BPM, span) / span;
  return Math.round(catalogueMs - (catalogueMs - SHORTEST_PR_MS) * share);
}

/** The generator of a rhythm at its rate: a sinus generator gets the PR interval of the rate. */
function generatorAt(generator: WaveformGenerator, rateBpm: number | null): WaveformGenerator {
  const { prMs } = generator.params;
  if (generator.id !== "sinus" || typeof prMs !== "number" || rateBpm === null) {
    return generator;
  }
  const atRate = sinusPrMs(prMs, rateBpm);
  return atRate === prMs
    ? generator
    : { ...generator, params: { ...generator.params, prMs: atRate } };
}

/**
 * Builds the rhythm of the patient from its catalogue entry. The generator is
 * copied from the catalogue, except the PR interval of a sinus generator, which
 * follows the rate (see {@link sinusPrMs}); the shock advisory descriptor follows
 * the effective rate and amplitude (see `followCommand`).
 *
 * @param definition - The catalogue entry.
 * @param options - Rate and amplitude that replace the defaults.
 * @param seed - Seed of the waveform generation (unsigned 32-bit integer).
 * @param startedAtMs - Session time at which the rhythm starts.
 * @returns The rhythm as clients see it.
 */
export function createRhythm(
  definition: RhythmDefinition,
  options: RhythmOptions,
  seed: number,
  startedAtMs: SessionTimeMs,
): PatientRhythm {
  const rateBpm = options.rateBpm ?? definition.defaultRateBpm;
  const amplitudeMv = options.amplitudeMv ?? definition.defaultAmplitudeMv;
  return {
    id: definition.id,
    category: definition.category,
    generator: generatorAt(definition.generator, rateBpm),
    rateBpm,
    amplitudeMv,
    seed,
    startedAtMs,
    shockAdvisory: followCommand(definition, rateBpm, amplitudeMv),
  };
}

/**
 * Vitals that apply together with a rhythm. They are the catalogue's default
 * vitals with `hr` set by one rule: a perfusing rhythm's heart rate is the
 * rhythm rate (0 for a rhythm without a rate); a non-perfusing rhythm takes
 * `hr` from the default vitals, or 0 when they give none (no cardiac output).
 *
 * @param definition - The catalogue entry.
 * @param rhythm - The rhythm built from the entry (carrying the effective rate).
 * @returns The vitals to set at once.
 */
export function rhythmVitals(
  definition: RhythmDefinition,
  rhythm: PatientRhythm,
): PartialNumericVitals {
  const hr =
    definition.category === "perfusing"
      ? (rhythm.rateBpm ?? 0)
      : (definition.defaultVitals.hr ?? 0);
  return { ...definition.defaultVitals, hr };
}
