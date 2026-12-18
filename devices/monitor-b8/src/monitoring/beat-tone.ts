import type { MonitorB8SetupProfile } from "@openresus/protocol";

import { gainOfVolume } from "../sound/gain.js";
import { pulsePitchHz } from "../sound/tone-pitch.js";
import { beatSourceOf, hrSourceOf } from "./hr-source.js";

import type { PlayToneEffect } from "../sound/tone-engine.js";
import type { BeatKind } from "./hr-source.js";
import type { MonitoringState } from "./monitoring-state.js";

/** The beat source in use for the tone and the heart symbol (B8-ECG-031). */
export function beatKindOf(state: MonitoringState, settings: MonitorB8SetupProfile): BeatKind {
  return beatSourceOf(settings.ecg.beatSource, hrSourceOf(settings.ecg.primaryHrSource, state.ecg));
}

/**
 * The tone of one beat (B8-ECG-031 to B8-ECG-034, B8-SND-010 to B8-SND-012, B8-SND-019). A QRS plays
 * `tone-beat` while ECG 1 is valid and the beat source is the ECG; a pleth pulse plays `tone-pulse`
 * while SpO2 has a value and the beat source is the pleth. Volume 0 plays nothing. `tone-pulse`
 * always has the pitch of the displayed SpO2; `tone-beat` has it while `Variable Beat Tone Source`
 * is `SpO2` and SpO2 has a value, and its fixed pitch otherwise. The audio service gets nothing for
 * a tone that is `unsure` (B8-SND-002).
 *
 * @param kind - `ecg` for a QRS, `pleth` for a pleth pulse.
 * @param state - The channels.
 * @param settings - The settings in force.
 * @returns The effect, or `undefined` when no tone is planned.
 */
export function beatTone(
  kind: BeatKind,
  state: MonitoringState,
  settings: MonitorB8SetupProfile,
): PlayToneEffect | undefined {
  const gain = gainOfVolume(settings.ecg.beatVolume);
  const { spo2 } = state.spo2.values;
  if (gain <= 0 || beatKindOf(state, settings) !== kind) {
    return undefined;
  }
  if (kind === "pleth") {
    return spo2 === undefined
      ? undefined
      : { type: "playTone", id: "tone-pulse", gain, pitchHz: pulsePitchHz(spo2) };
  }
  if (state.ecg.shown === undefined) {
    return undefined;
  }
  const pitchHz =
    settings.spo2.variableBeatToneSource === "spo2" && spo2 !== undefined
      ? pulsePitchHz(spo2)
      : undefined;
  return { type: "playTone", id: "tone-beat", gain, ...(pitchHz === undefined ? {} : { pitchHz }) };
}

/**
 * The preview of a `Beat Volume` change: `tone-beat` once at the new volume (B8-SND-014); volume 0
 * plays nothing.
 *
 * @param volume - The new volume, 0 to 10.
 * @returns The effect, or `undefined` for volume 0.
 */
export function beatPreview(volume: number): PlayToneEffect | undefined {
  const gain = gainOfVolume(volume);
  return gain > 0 ? { type: "playTone", id: "tone-beat", gain } : undefined;
}
