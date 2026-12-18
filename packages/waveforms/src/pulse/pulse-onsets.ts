import { planCrossFade } from "../ecg/cross-fade.js";
import { planPacingForWindow } from "../ecg/pacing-window.js";
import { isSuppressed } from "../ecg/pacing.js";
import { onsetsBetweenOf, qrsOnsetsOf } from "../ecg/qrs-onsets.js";
import { createRhythmModel } from "../ecg/rhythm-model.js";
import { leadInOnsets } from "./pulse-lead-in.js";

import type { CrossFade } from "../ecg/cross-fade.js";
import type { TimeWindow } from "../ecg/pacing.js";
import type { RhythmModel } from "../ecg/rhythm-model.js";
import type { PulsePacing, PulseSource } from "./pulse-input.js";

/** QRS onsets of a rhythm that make a pulse: those of a perfusing rhythm; a rhythm without output has none. */
function perfusingOnsets(model: RhythmModel, fromMs: number, toMs: number): readonly number[] {
  return model.rhythm.category === "perfusing" ? qrsOnsetsOf(model, fromMs, toMs) : [];
}

/**
 * The perfusing onsets of the current rhythm and, during a rhythm change, of
 * the previous one up to the boundary of the cross-fade of the ECG. A train
 * that starts with a perfusing rhythm (no rhythm before it, or one that is
 * perfusing too) is taken as running since before its start (see `leadInOnsets`).
 */
function intrinsicOnsets(
  current: RhythmModel,
  previous: RhythmModel | undefined,
  fade: CrossFade | undefined,
  window: TimeWindow,
): readonly number[] {
  if (previous === undefined || fade === undefined) {
    return [
      ...leadInOnsets(current, window),
      ...perfusingOnsets(current, window.fromMs, window.toMs),
    ];
  }
  return [
    ...leadInOnsets(previous, window),
    ...perfusingOnsets(
      previous,
      window.fromMs,
      Math.min(window.toMs, Math.max(window.fromMs, fade.boundaryMs)),
    ),
    ...perfusingOnsets(
      current,
      Math.max(window.fromMs, fade.boundaryMs),
      Math.max(window.toMs, fade.boundaryMs),
    ),
  ];
}

/** Whether the paced complexes give pulses: the heart contracts after capture and the patient has a pulse (a missing flag does not silence them). */
function givesPulses(pacing: PulsePacing): boolean {
  return pacing.mechanicalCapture && pacing.pulsePresent !== false;
}

/**
 * The onsets of the mechanical beats in a period, in ascending order: the QRS
 * onsets of the beats that perfuse, as the ECG draws them (the same beat
 * schedule, the same rhythm change, the same pacing decisions). A rhythm
 * without a pulse (the category `nonPerfusing`) gives none. With pacing, an
 * intrinsic beat that the pacing suppresses gives no pulse, and every captured
 * paced complex gives one when the heart contracts after capture
 * (`mechanicalCapture`) and the snapshot says the patient has a pulse
 * (`pulsePresent`, unless it is absent), whatever the rhythm underneath (PM-04).
 *
 * @param source - Rhythm, previous rhythm and pacing.
 * @param window - The period in milliseconds.
 * @returns The onsets.
 * @throws {WaveformError} The errors of `createBeatSchedule` for a rhythm that cannot be scheduled.
 */
export function planPulseOnsets(source: PulseSource, window: TimeWindow): readonly number[] {
  const current = createRhythmModel(source.rhythm);
  const previous =
    source.previousRhythm === undefined ? undefined : createRhythmModel(source.previousRhythm);
  const fade = previous === undefined ? undefined : planCrossFade(previous, current);
  const intrinsic = intrinsicOnsets(current, previous, fade, window);
  if (source.pacing === undefined) {
    return intrinsic;
  }
  const plan = planPacingForWindow(source.pacing, window, onsetsBetweenOf(current, previous, fade));
  const kept = intrinsic.filter((atMs) => !isSuppressed(plan.suppressed, atMs));
  const paced = givesPulses(source.pacing)
    ? plan.complexes
        .map((complex) => complex.atMs)
        .filter((atMs) => atMs >= window.fromMs && atMs < window.toMs)
    : [];
  return [...kept, ...paced].sort((first, second) => first - second);
}
