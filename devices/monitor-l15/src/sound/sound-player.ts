import { isAudible } from "@openresus/device-sdk";
import type { AudioService, Clock } from "@openresus/device-sdk";

import metronomeTockUrl from "../../assets/sounds/metronome-tock.mp3";
import { statusOfSound } from "./sound-status.js";
import { gainOfStep, toneDefinition } from "./tones.js";
import { createVoiceChannel } from "./voice-channel.js";

import type {
  PlayToneEffect,
  PlayVoiceEffect,
  StopToneEffect,
  StopVoiceEffect,
} from "../machine/effects.js";
import type { SoundId, SoundStatus } from "./sound-status.js";
import type { ToneVolumes } from "./tones.js";
import type { VoicePack } from "./voice-files.js";

/** The machine effects the sound player carries out. */
export type SoundEffect = PlayToneEffect | StopToneEffect | PlayVoiceEffect | StopVoiceEffect;

/** Dependencies of the sound player. */
export interface SoundPlayerOptions {
  /** The audio service of the device context. */
  readonly audio: AudioService;
  /** Injected clock; the alert-to-voice delay runs on it (L15-SND-007). */
  readonly clock: Clock;
  /** The locale of the device; read at every prompt, so a language change applies at once. */
  readonly locale: () => string;
  /** The volumes in force; read at every sound (L15-SND-004). */
  readonly volumes: () => ToneVolumes;
  /** Voice packs; defaults to the packs of the device. */
  readonly packs?: ReadonlyMap<string, VoicePack>;
  /** The status of a sound; defaults to the manifest {@link statusOfSound}. */
  readonly status?: (id: SoundId) => SoundStatus;
}

/** Carries out sound effects of the machine through the audio service. */
export interface SoundPlayer {
  /** Plays or stops the sound of one effect. */
  handle(effect: SoundEffect): void;
  /** Cancels a prompt that is waiting for the end of its alert tone. */
  dispose(): void;
}

function ignoreSampleFailure(): void {
  // A sample that cannot be loaded or played stays silent.
}

/**
 * Creates the sound player (L15-SND-001..011): it turns the `playTone`,
 * `stopTone`, `playVoice` and `stopVoice` effects of the machine into calls
 * of the audio service. Levels follow the volumes in force; a tone at level 0
 * is not played. Voice prompts go through the voice channel. A sound whose status in the
 * manifest is not `verified` is not played at all (L15-SND-012); the machine and the
 * timings are unchanged.
 *
 * @param options - The audio service, clock, locale and volumes.
 * @returns The player.
 */
export function createSoundPlayer(options: SoundPlayerOptions): SoundPlayer {
  const { audio } = options;
  const status = options.status ?? statusOfSound;
  const voices = createVoiceChannel({
    audio,
    clock: options.clock,
    locale: options.locale,
    status,
    ...(options.packs === undefined ? {} : { packs: options.packs }),
  });

  const playTone = (effect: PlayToneEffect): void => {
    if (!isAudible(status(effect.id))) {
      return;
    }
    const volumes = options.volumes();
    if (effect.id === "tone-metronome-tock") {
      const volume = gainOfStep(volumes.alarm);
      if (volume > 0) {
        audio.playSample(metronomeTockUrl, { id: effect.id, volume }).catch(ignoreSampleFailure);
      }
      return;
    }
    const definition = toneDefinition({
      id: effect.id,
      volumes,
      ...(effect.value === undefined ? {} : { spo2Percent: effect.value }),
    });
    if (definition !== undefined && definition.gain !== 0) {
      audio.playTone(definition);
    }
  };

  return {
    handle(effect: SoundEffect): void {
      switch (effect.type) {
        case "playTone":
          playTone(effect);
          break;
        case "stopTone":
          audio.stopTone(effect.id);
          break;
        case "playVoice":
          voices.play(effect.id, options.volumes());
          break;
        case "stopVoice":
          voices.stop();
          break;
      }
    },
    dispose(): void {
      voices.stop();
    },
  };
}
