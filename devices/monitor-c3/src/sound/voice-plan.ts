import { entryOf } from "../lookup.js";
import { gainOfVolume } from "./gain.js";
import { mayPlayVoice, startVoice } from "./voice-queue.js";
import { VOICE_LENGTHS_MS } from "./voice-table.js";

import type { VoiceId } from "./voice-files.js";
import type { VoiceSettings, VoiceState } from "./voice-queue.js";

/** A playing prompt is stopped by a new one (SN02). */
export interface StopVoiceStep {
  readonly kind: "stop";
  readonly id: VoiceId;
}

/** A prompt starts at a gain and plays for its length (SN02). */
export interface PlayVoiceStep {
  readonly kind: "play";
  readonly id: VoiceId;
  readonly gain: number;
  readonly lengthMs: number;
}

/** One step of the audio service for a prompt that becomes due (SN02). */
export type VoiceStep = StopVoiceStep | PlayVoiceStep;

/** What happens to the voice when prompts become due. */
export interface VoicePlan {
  readonly state: VoiceState;
  readonly steps: readonly VoiceStep[];
}

/**
 * Plays the prompts that became due, one after the other: a prompt that may not sound plays
 * nothing, the prompt that already plays is not restarted, a new prompt stops the playing one and
 * starts at gain `voice.volume / 10` (SN02, SN03, SN04, C3-SND-011, C3-SND-012, C3-SND-018).
 *
 * @param state - The voice state.
 * @param due - The prompts that are due, in due order.
 * @param settings - The voice settings of the setup.
 * @returns The new voice state and the steps for the audio service.
 */
export function planVoices(
  state: VoiceState,
  due: readonly VoiceId[],
  settings: VoiceSettings,
): VoicePlan {
  let current = state;
  const steps: VoiceStep[] = [];
  for (const id of due) {
    if (!mayPlayVoice(id, settings)) {
      continue;
    }
    const start = startVoice(current, id);
    if (!start.starts) {
      continue;
    }
    current = start.state;
    if (start.stopped !== undefined) {
      steps.push({ kind: "stop", id: start.stopped });
    }
    steps.push({
      kind: "play",
      id,
      gain: gainOfVolume(settings.volume),
      lengthMs: entryOf(VOICE_LENGTHS_MS, id),
    });
  }
  return { state: current, steps };
}
