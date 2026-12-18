import { isAudible } from "@openresus/device-sdk";
import type { AudioService } from "@openresus/device-sdk";

import { statusOfSound } from "./sound-status.js";
import { atPitch } from "./tone-pitch.js";
import { TONES } from "./tone-table.js";
import { VOICE_PACKS, voiceUrl } from "./voice-files.js";

import type { SoundEffect } from "../machine/effects.js";
import type { SoundId, SoundStatus } from "./sound-status.js";
import type { VoicePack } from "./voice-files.js";

/** Where the sound engine gets what it needs from the host. */
export interface SoundEngineOptions {
  /** The audio service of the host; the host unlocks it with a user gesture (C3-SND-017). */
  readonly audio: AudioService;
  /** The locale of the voice pack; read at each prompt, because the language waits for a switch-on. */
  readonly locale: () => string;
  /** The voice packs by locale; the packs of the device when omitted (C3-SND-022). */
  readonly packs?: ReadonlyMap<string, VoicePack>;
  /** The status of a sound; defaults to the manifest {@link statusOfSound} (FD-02). */
  readonly status?: (id: SoundId) => SoundStatus;
}

/** Plays what the machine asks for. */
export interface SoundEngine {
  /** Executes one sound effect of the machine. */
  handle(effect: SoundEffect): void;
}

/**
 * Connects the sound effects of the machine to the audio service: tones are synthesised from the
 * tone table at the gain the machine computed, voice prompts are the recordings of the voice pack of
 * the locale. Tones and a voice prompt mix without ducking (C3-SND-023); nothing is played for a
 * prompt that no pack has (C3-SND-021, C3-SND-022). Playing is ignored by the service until the
 * host unlocks it (C3-SND-017). A tone or prompt whose status in the manifest is not `verified`
 * is not sent to the audio service (C3-SND-024, FD-02); the machine has already planned its
 * timing, so nothing else changes.
 *
 * @param options - The audio service and the locale.
 * @returns The engine.
 */
export function createSoundEngine(options: SoundEngineOptions): SoundEngine {
  const { audio, locale, packs = VOICE_PACKS, status = statusOfSound } = options;
  return {
    handle(effect: SoundEffect): void {
      switch (effect.type) {
        case "playTone":
          if (isAudible(status(effect.id))) {
            audio.playTone({
              ...atPitch(TONES[effect.id], effect.pitchHz),
              gain: effect.gain,
            });
          }
          return;
        case "stopTone":
          audio.stopTone(effect.id);
          return;
        case "playVoice": {
          const url = voiceUrl(locale(), effect.id, packs);
          if (url !== undefined && isAudible(status(effect.id))) {
            audio.playSample(url, { id: effect.id, volume: effect.gain }).catch(() => {
              // A recording that cannot be loaded plays nothing; the texts and timings are unchanged (C3-SND-021).
            });
          }
          return;
        }
        case "stopVoice":
          audio.stopSample(effect.id);
          return;
      }
    },
  };
}
