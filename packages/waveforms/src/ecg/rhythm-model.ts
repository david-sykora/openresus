import { createSeededRng } from "@openresus/kernel";
import type { Rng } from "@openresus/kernel";
import type { PatientRhythm } from "@openresus/protocol";

import { createBeatSchedule } from "../schedule/create-beat-schedule.js";
import { parseGenerator } from "../schedule/parse-generator.js";

import type { BeatKind, BeatSchedule } from "../schedule/beat-event.js";
import type { ParsedGenerator } from "../schedule/generator-schemas.js";
import type { AxisTurn } from "./beat-render.js";
import type { BeatTemplateId } from "./beat-template.js";

/** Milliseconds in a minute. */
const MS_PER_MINUTE = 60_000;

/** Beat interval assumed for the repolarisation of a rhythm without a usable rate, in milliseconds. */
export const DEFAULT_INTERVAL_MS = 1000;

/** The amplitude in millivolts that a beat template draws at scale 1 (lead II QRS peak to peak). */
export const REFERENCE_AMPLITUDE_MV = 1;

/** Degrees in a full turn. */
const FULL_TURN_DEG = 360;

/**
 * Rate from which the ventricular beats of the generator `ventricular` are
 * those of a tachycardia, in beats per minute (the definition of a tachycardia).
 * The catalogue has idioventricular rhythm at 20 to 40 and VT at 100 to 250.
 */
export const VENTRICULAR_TACHYCARDIA_MIN_RATE_BPM = 100;

/** Everything about a rhythm that sampling needs and that does not depend on a window. */
export interface RhythmModel {
  /** The rhythm. */
  readonly rhythm: PatientRhythm;
  /** The validated generator. */
  readonly generator: ParsedGenerator;
  /** The beats of the rhythm. */
  readonly schedule: BeatSchedule;
  /** Mean beat interval in milliseconds. */
  readonly intervalMs: number;
  /** Seeded source of all the noise of the rhythm; fork it, never draw from it. */
  readonly rng: Rng;
}

/**
 * Prepares a rhythm for sampling.
 *
 * @param rhythm - The rhythm of a patient snapshot.
 * @returns The model.
 * @throws {WaveformError} When the generator or the rate is unusable (see `createBeatSchedule`).
 */
export function createRhythmModel(rhythm: PatientRhythm): RhythmModel {
  const generator = parseGenerator(rhythm.generator);
  const rate = rhythm.rateBpm;
  return {
    rhythm,
    generator,
    schedule: createBeatSchedule(rhythm),
    intervalMs: rate !== null && rate > 0 ? MS_PER_MINUTE / rate : DEFAULT_INTERVAL_MS,
    rng: createSeededRng(rhythm.seed).fork("ecg"),
  };
}

/**
 * Whether a generator draws a continuous signal instead of beats.
 *
 * @param generator - The generator.
 * @returns `true` for fibrillation and asystole.
 */
export function isContinuous(generator: ParsedGenerator): boolean {
  return generator.id === "fibrillation" || generator.id === "asystole";
}

function ventricularTemplateFor(
  generator: ParsedGenerator,
  rateBpm: number | null,
): BeatTemplateId {
  const tachycardia =
    generator.id === "polymorphic-vt" ||
    (rateBpm !== null && rateBpm >= VENTRICULAR_TACHYCARDIA_MIN_RATE_BPM);
  return tachycardia ? "ventricular-tachycardia" : "ventricular";
}

function sinusTemplateFor(generator: ParsedGenerator): BeatTemplateId {
  if (generator.id !== "sinus") {
    return "normal";
  }
  switch (generator.params.morphology) {
    case "bundle-branch-block":
      return "bundle-branch-block";
    case "right-bundle-branch-block":
      return "right-bundle-branch-block";
    case "normal":
      return "normal";
  }
}

/**
 * The morphology of a beat of a rhythm.
 *
 * @param kind - Origin of the beat.
 * @param generator - The generator of the rhythm.
 * @param rateBpm - The ventricular rate of the rhythm; tells ventricular tachycardia from an idioventricular rhythm.
 * @returns The template id.
 */
export function templateIdFor(
  kind: BeatKind,
  generator: ParsedGenerator,
  rateBpm: number | null,
): BeatTemplateId {
  switch (kind) {
    case "sinus":
      return sinusTemplateFor(generator);
    case "atrial":
      return generator.id === "atrial-flutter" ? "flutter-conducted" : "normal";
    case "junctional":
      return "junctional";
    case "ventricular":
      return ventricularTemplateFor(generator, rateBpm);
    case "escape":
      return "escape";
    case "paced":
      return "paced";
  }
}

/**
 * The twist of a beat of polymorphic VT: the heart vector of beat `n` is rotated about the fixed
 * inferior-anterior axis `(0, 0.7071, 0.7071)` (`TWIST_AXIS`) by `360 x (n mod twistCycleBeats) /
 * twistCycleBeats` degrees (WC-07, VW-04), so the complexes wax and
 * wane and change polarity around the baseline in every lead. Other rhythms do not twist.
 *
 * @param generator - The generator of the rhythm.
 * @param beatIndex - Index of the beat in its stream (independent of any window).
 * @returns The rotation, or `undefined` for a rhythm without a twist.
 */
export function axisTurnFor(generator: ParsedGenerator, beatIndex: number): AxisTurn | undefined {
  if (generator.id !== "polymorphic-vt") {
    return undefined;
  }
  const cycle = generator.params.twistCycleBeats;
  return { angleDeg: (FULL_TURN_DEG * (beatIndex % cycle)) / cycle };
}
