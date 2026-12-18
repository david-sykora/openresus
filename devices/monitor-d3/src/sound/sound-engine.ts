import type { AudioService, Clock } from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";
import { createAlarmToneEngine } from "./alarm-tone-engine.js";
import { gainOfVolume } from "./gain.js";
import { createTonePlayer } from "./tone-player.js";
import { TONE_IDS, TONES, chargingTone, pulsePitchHz, pulseTone } from "./tone-table.js";
import { createVoiceChannel } from "./voice-channel.js";
import { FACTORY_VOICE_SETTINGS } from "./voice-settings.js";

import type { AlarmToneRequest } from "./alarm-tone-request.js";
import type { SoundVolume } from "./gain.js";
import type { SoundPort } from "./sound-port.js";
import type { SoundId, SoundStatus } from "./sound-status.js";
import type { ToneId } from "./tone-table.js";
import type { VoiceQueueState } from "./voice-queue.js";
import type { VoiceSettings } from "./voice-settings.js";

/** Where the sound engine gets what it needs from the host. */
export interface SoundEngineOptions {
  /** The audio service of the host; the host unlocks it with a user gesture (D3-SND-023). */
  readonly audio: AudioService;
  /** The injected clock; it times the slots of the voice queue (TS-40). */
  readonly clock: Clock;
  /** The voice settings in force when a prompt or the metronome is planned; the factory settings by default. */
  readonly voice?: () => VoiceSettings;
  /** Whether the state that triggered a waiting prompt still holds; always by default (D3-SND-026). */
  readonly applies?: (trigger: string) => boolean;
  /** The status of a sound; defaults to the manifest `statusOfSound` (FD-02). */
  readonly status?: (id: SoundId) => SoundStatus;
}

/**
 * The sound engine: the {@link SoundPort} of the machine plus the engine API for the
 * other sounds (D3-SND-006, D3-SND-007, D3-SND-014 to D3-SND-017).
 */
export interface SoundEngine extends SoundPort {
  /** Gives the engine the alarm tone request of the alarm system (D3-SND-009 to D3-SND-013). */
  readonly setAlarmRequest: (request: AlarmToneRequest) => void;
  /** The voice queue, for tests and the owners of the triggers. */
  readonly voiceQueue: () => VoiceQueueState;
}

/** Whether a sound id is a tone. */
function isToneId(id: SoundId): id is ToneId {
  return TONE_IDS.some((tone) => tone === id);
}

/**
 * Connects the sounds of the device to the audio service: tones are synthesised from the tone table
 * at the gain of the volume (D3-SND-001, D3-SND-018). Only `verified` tones are sent; the others
 * are planned and send nothing (D3-SND-002), as does a volume of 0. Voice prompts occupy their slot
 * in the queue and send nothing: no audio file exists (D3-SND-025). Sounds of different kinds mix
 * without ducking (D3-SND-020). Playing is ignored by the service until the host unlocks it
 * (D3-SND-023).
 *
 * @param options - The audio service, the clock and the seams for settings, triggers and status.
 * @returns The engine.
 */
export function createSoundEngine(options: SoundEngineOptions): SoundEngine {
  const player = createTonePlayer(options.audio, options.status);
  const voice = options.voice ?? ((): VoiceSettings => FACTORY_VOICE_SETTINGS);
  const voices = createVoiceChannel({
    clock: options.clock,
    voice,
    applies: options.applies ?? ((): boolean => true),
  });
  const alarm = createAlarmToneEngine({
    play: player.play,
    stop: player.stop,
    reminder: TONES["tone-alarm-reminder"],
    clock: options.clock,
  });
  return {
    play(id: SoundId, volume: SoundVolume = 10): void {
      if (isToneId(id)) {
        player.play(id, entryOf(TONES, id), gainOfVolume(volume));
      } else {
        voices.speak({ id, trigger: "" });
      }
    },
    stop(id: SoundId): void {
      if (isToneId(id)) {
        player.stop(id);
      } else {
        voices.stop(id);
      }
    },
    stopAll(): void {
      alarm.reset();
      voices.clear();
      TONE_IDS.forEach(player.stop);
    },
    setAlarmRequest: alarm.apply,
    startCharging(chargeTimeS: number, volume: SoundVolume): void {
      player.play("tone-charging", chargingTone(chargeTimeS), gainOfVolume(volume));
    },
    playPulse(spo2: number | undefined, volume: SoundVolume): void {
      if (spo2 !== undefined && pulsePitchHz(spo2) > 0) {
        player.play("tone-pulse", pulseTone(spo2), gainOfVolume(volume));
      }
    },
    playMetronome(): void {
      const settings = voice();
      if (settings.prompts) {
        player.play("tone-metronome", TONES["tone-metronome"], gainOfVolume(settings.volume));
      }
    },
    speak: voices.speak,
    clearVoices: voices.clear,
    voiceQueue: voices.queue,
  };
}
