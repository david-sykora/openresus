import type { PatientRhythm } from "@openresus/protocol";

import { assertMinimumQrsSpacing, createScheduleFromStreams } from "./event-stream.js";
import { planStreams } from "./generator-registry.js";

import type { BeatSchedule } from "./beat-event.js";

/**
 * Creates the beat schedule of a rhythm: when each beat happens and what kind
 * of beat it is, as a pure function of session time. The schedule starts at
 * `rhythm.startedAtMs`; per-beat randomness derives from `rhythm.seed` and the
 * beat index, so any window can be asked in any order with the same result.
 *
 * Rhythms of continuous generators (fibrillation, asystole) have no beats and
 * give an empty schedule.
 *
 * @param rhythm - The rhythm as published in a patient snapshot.
 * @returns The schedule.
 * @throws {WaveformError} `UNKNOWN_GENERATOR` or `INVALID_GENERATOR_PARAMS` for a
 *   bad generator descriptor; `INVALID_RATE` when a beat-based rhythm has no rate
 *   above 0; `INVALID_TIMING` when rate and parameters put QRS complexes closer
 *   than the refractory minimum.
 */
export function createBeatSchedule(rhythm: PatientRhythm): BeatSchedule {
  const streams = planStreams(rhythm.generator, {
    startMs: rhythm.startedAtMs,
    seed: rhythm.seed,
    rateBpm: rhythm.rateBpm,
  });
  assertMinimumQrsSpacing(streams);
  return createScheduleFromStreams(streams);
}
