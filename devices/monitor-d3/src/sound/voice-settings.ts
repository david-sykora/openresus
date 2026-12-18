import type { MonitorD3SetupProfile } from "@openresus/protocol";

import type { VolumeLevel } from "./gain.js";

/** What the sound engine reads of the AED setup (D3-SND-017, D3-SND-028). */
export interface VoiceSettings {
  /** `aed.voicePrompts`: voice prompts are planned only while it is on (D3-SND-028). */
  readonly prompts: boolean;
  /** `aed.voiceVolume`: the volume of the voice prompts and of the metronome (D3-SND-017, D3-SND-019). */
  readonly volume: VolumeLevel;
  /** The language of the voice pack that follows `general.language`, or `undefined` while no pack exists (D3-SND-028). */
  readonly pack: VoiceLanguage | undefined;
}

/** A language of the device screen and of the voice pack (D3-SND-028). */
export type VoiceLanguage = MonitorD3SetupProfile["general"]["language"];

/** The factory settings: prompts on, volume `High` (06), and no pack (none ships). */
export const FACTORY_VOICE_SETTINGS: VoiceSettings = {
  prompts: true,
  volume: "high",
  pack: undefined,
};

/** The voice packs that ship: none (D3-SND-028). */
export const SHIPPED_VOICE_PACKS: readonly VoiceLanguage[] = [];

/**
 * The voice pack that follows `general.language` with a fallback to English (D3-SND-028).
 *
 * @param language - `general.language` of the profile in force.
 * @param shipped - The packs that exist; none ships.
 * @returns The language of the pack that is used, or `undefined` when no pack exists.
 */
export function voicePackOf(
  language: VoiceLanguage,
  shipped: readonly VoiceLanguage[] = SHIPPED_VOICE_PACKS,
): VoiceLanguage | undefined {
  if (shipped.includes(language)) {
    return language;
  }
  return shipped.includes("en") ? "en" : undefined;
}

/**
 * The voice settings of a profile: whether prompts are on, their volume and the pack that follows
 * the screen language (D3-SND-028).
 *
 * @param profile - The setup profile in force.
 * @returns The settings.
 */
export function voiceSettingsOf(profile: MonitorD3SetupProfile): VoiceSettings {
  return {
    prompts: profile.aed.voicePrompts,
    volume: profile.aed.voiceVolume,
    pack: voicePackOf(profile.general.language),
  };
}
