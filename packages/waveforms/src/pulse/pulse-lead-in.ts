import { qrsOnsetsOf } from "../ecg/qrs-onsets.js";
import { MIN_BEAT_INTERVAL_MS } from "../schedule/beat-event.js";
import { MAX_PULSE_INTERVAL_MS } from "./pulse-beats.js";

import type { TimeWindow } from "../ecg/pacing.js";
import type { RhythmModel } from "../ecg/rhythm-model.js";

/** How far after the start of a rhythm the first two beats are looked for, in milliseconds. */
const PROBE_MS = 2 * MAX_PULSE_INTERVAL_MS;

/**
 * The beats a perfusing rhythm had before it started, as if it had always run
 * at the interval of its first two beats: one every interval back from the
 * first beat. They make the pulses of a patient who is already perfused start
 * in steady state, with no growth from the level without flow. A rhythm without
 * output, and a rhythm with fewer than two beats close together, have none.
 *
 * Every beat is placed from the first beat and the interval alone, so any
 * window gets the same lead-in beats.
 *
 * @param model - The rhythm.
 * @param window - The period in milliseconds.
 * @returns The lead-in onsets within the period, in ascending order.
 */
export function leadInOnsets(model: RhythmModel, window: TimeWindow): readonly number[] {
  if (model.rhythm.category !== "perfusing") {
    return [];
  }
  const startMs = model.rhythm.startedAtMs;
  const [first, second] = qrsOnsetsOf(model, startMs, startMs + PROBE_MS);
  if (first === undefined || second === undefined || second - first > MAX_PULSE_INTERVAL_MS) {
    return [];
  }
  const intervalMs = Math.max(second - first, MIN_BEAT_INTERVAL_MS);
  const nearest = Math.max(1, Math.floor((first - window.toMs) / intervalMs) + 1);
  const farthest = Math.floor((first - window.fromMs) / intervalMs);
  return Array.from(
    { length: Math.max(0, farthest - nearest + 1) },
    (_, step) => first - (farthest - step) * intervalMs,
  );
}
