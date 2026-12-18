import type { MonitorD3SetupProfile } from "@openresus/protocol";

import { voiceSettingsOf } from "./voice-settings.js";

import type { VolumeLevel } from "./gain.js";
import type { VoiceSettings } from "./voice-settings.js";

/** The part of the trainee settings the voice seams read: the voice volume of the mission (D3-AED-094). */
export interface VoiceSeamSettings {
  readonly voiceVolume: VolumeLevel;
}

/** The part of the AED state the voice seams read: the state that triggers a prompt. */
export interface VoiceSeamAed {
  readonly phase: string;
}

/** The part of the therapy the voice seams read. */
export interface VoiceSeamTherapy {
  readonly aed: VoiceSeamAed | undefined;
}

/** What the voice seams read of the machine: the profile, the voice volume of the mission and the state of the AED. */
export interface VoiceSeamContext {
  readonly profile: MonitorD3SetupProfile;
  readonly traineeSettings: VoiceSeamSettings;
  readonly therapy: VoiceSeamTherapy;
}

/** What the sound engine reads of the machine when it plans a voice prompt or the metronome. */
export interface VoiceSeams {
  readonly voice: () => VoiceSettings;
  readonly applies: (trigger: string) => boolean;
}

/**
 * The seams of the voice queue: the voice settings with the voice volume of the mission, not the
 * profile field (D3-SND-019), and whether the AED state that triggered a waiting prompt still
 * holds; a prompt without a trigger (the ventilation prompt of the metronome) always applies
 * (D3-SND-026).
 *
 * @param contextOf - The context of the machine now.
 * @returns The seams.
 */
export function voiceSeamsOf(contextOf: () => VoiceSeamContext): VoiceSeams {
  return {
    voice: (): VoiceSettings => {
      const { profile, traineeSettings } = contextOf();
      return { ...voiceSettingsOf(profile), volume: traineeSettings.voiceVolume };
    },
    applies: (trigger: string): boolean =>
      trigger === "" || contextOf().therapy.aed?.phase === trigger,
  };
}
