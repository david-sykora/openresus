import type { AudioService, Clock } from "@openresus/device-sdk";

import { createAlarmToneEngine } from "./alarm-tone-engine.js";
import { gainOfVolume } from "./gain.js";
import { pulsePitchHz } from "./tone-pitch.js";
import { createTonePlayer } from "./tone-player.js";
import { TONE_IDS } from "./tone-table.js";

import type { AlarmToneRequest } from "./alarm-tone-request.js";
import type { SoundStatus } from "./sound-status.js";
import type { TonePlayer } from "./tone-player.js";
import type { ToneId } from "./tone-table.js";

/** The device asks the audio service to play a tone at a gain from 0 to 1 (`tone:<id>`). */
export interface PlayToneEffect {
  readonly type: "playTone";
  readonly id: ToneId;
  /** The linear amplitude relative to the device maximum, before the own gain of the tone. */
  readonly gain: number;
  /** Every burst at this pitch instead of the pitch of the tone table (B8-SND-011, B8-SND-012). */
  readonly pitchHz?: number;
}

/** The device asks the audio service to stop a tone (`tone-stop:<id>`). */
export interface StopToneEffect {
  readonly type: "stopTone";
  readonly id: ToneId;
}

/** Every tone stops at once (B8-SND-017, B8-SND-018). */
export interface StopAllTonesEffect {
  readonly type: "stopAllTones";
}

/** The volume of an alarm tone was set in the `Audible & Visual` tab: one pass of its tone plays at the new value (B8-ALM-170, B8-SND-014). */
export interface PreviewVolumeEffect {
  readonly type: "previewVolume";
  readonly preview: "alarmHighMedium" | "alarmLow";
  /** The new volume step, 1 to 10. */
  readonly volume: number;
}

/** The effects of the machine that go to the sound engine. */
export type SoundEffect =
  PlayToneEffect | StopToneEffect | StopAllTonesEffect | PreviewVolumeEffect;

/** The beat tone of one beat (B8-SND-010, B8-SND-012). */
export interface BeatRequest {
  /** `ecg.beatVolume`, 0 (silent) to 10. */
  readonly volume: number;
  /** The displayed SpO2 in percent, or `undefined` without one. */
  readonly spo2: number | undefined;
  /** `spo2.variableBeatToneSource` is `spo2`: the beat tone takes the pulse pitch (B8-SND-012). */
  readonly variablePitch: boolean;
}

/** The volumes that have a preview (B8-SND-014). */
export type VolumePreview = "beat" | "nibpDone" | "alarmHighMedium" | "alarmLow";

/** Where the sound engine gets what it needs from the host. */
export interface SoundEngineOptions {
  /** The audio service of the host; the host unlocks it with a user gesture (B8-SND-023). */
  readonly audio: AudioService;
  /** The injected clock; it times the repeat of the low alarm tone. */
  readonly clock: Clock;
  /** The status of a tone; defaults to the manifest `statusOfSound`. */
  readonly status?: (id: ToneId) => SoundStatus;
}

/** Plays what the machine and the alarm system ask for. */
export interface SoundEngine {
  /** Executes one sound effect of the machine. */
  readonly handle: (effect: SoundEffect) => void;
  /** Gives the engine the alarm tone request of the alarm system (B8-SND-004 to B8-SND-009). */
  readonly setAlarmTones: (request: AlarmToneRequest) => void;
  /** Plays the beat tone of an ECG beat (B8-SND-010, B8-SND-012). */
  readonly playBeat: (request: BeatRequest) => void;
  /** Plays the pulse tone of a pleth pulse; no displayed SpO2 plays nothing (B8-SND-011). */
  readonly playPulse: (volume: number, spo2: number | undefined) => void;
  /** Plays `tone-nibp-done` at the completed volume (B8-SND-013). */
  readonly playNibpDone: (volume: number) => void;
  /** Plays the tone of a volume once at its new value, each change restarting it (B8-SND-014). */
  readonly previewVolume: (preview: VolumePreview, volume: number) => void;
  /** Stops every tone at once and forgets what the alarm tones were doing (B8-SND-018). */
  readonly stopAll: () => void;
}

/** The alarm tones whose volume previews play under their own IDs. */
const PREVIEWED_ALARM_TONES: readonly ToneId[] = ["tone-alarm-medium", "tone-alarm-low"];

/**
 * Plays the tone of a volume once at the new value (B8-SND-014). The alarm tones play as previews
 * under their own IDs: a running alarm tone of the same entry goes on (OQ-1423).
 */
function preview(player: TonePlayer, kind: VolumePreview, volume: number): void {
  const gain = gainOfVolume(volume);
  switch (kind) {
    case "beat":
      player.play("tone-beat", gain);
      return;
    case "nibpDone":
      player.play("tone-nibp-done", gain);
      return;
    case "alarmHighMedium":
      player.preview("tone-alarm-medium", gain);
      return;
    case "alarmLow":
      player.preview("tone-alarm-low", gain);
      return;
  }
}

/**
 * Connects the sounds of the device to the audio service: tones are synthesised from the tone
 * table at the gain the caller computed (B8-SND-001). Only `verified` tones are sent; the others
 * are planned and send nothing (B8-SND-002), as does a volume of 0 (B8-SND-019). Tones of different
 * kinds mix without ducking (B8-SND-021). Playing is ignored by the service until the host unlocks
 * it (B8-SND-023).
 *
 * @param options - The audio service, the clock and the test seam for the status.
 * @returns The engine.
 */
export function createSoundEngine(options: SoundEngineOptions): SoundEngine {
  const player = createTonePlayer(options.audio, options.status);
  const alarm = createAlarmToneEngine({
    clock: options.clock,
    play: player.play,
    stop: player.stop,
  });
  const stopAll = (): void => {
    alarm.reset();
    TONE_IDS.forEach(player.stop);
    PREVIEWED_ALARM_TONES.forEach(player.stopPreview);
  };
  return {
    handle(effect: SoundEffect): void {
      switch (effect.type) {
        case "playTone":
          player.play(effect.id, effect.gain, effect.pitchHz);
          return;
        case "stopTone":
          player.stop(effect.id);
          return;
        case "stopAllTones":
          stopAll();
          return;
        case "previewVolume":
          preview(player, effect.preview, effect.volume);
          return;
      }
    },
    setAlarmTones: alarm.apply,
    playBeat(request: BeatRequest): void {
      const pitch =
        request.variablePitch && request.spo2 !== undefined
          ? pulsePitchHz(request.spo2)
          : undefined;
      player.play("tone-beat", gainOfVolume(request.volume), pitch);
    },
    playPulse(volume: number, spo2: number | undefined): void {
      if (spo2 !== undefined) {
        player.play("tone-pulse", gainOfVolume(volume), pulsePitchHz(spo2));
      }
    },
    playNibpDone(volume: number): void {
      player.play("tone-nibp-done", gainOfVolume(volume));
    },
    previewVolume(kind: VolumePreview, volume: number): void {
      preview(player, kind, volume);
    },
    stopAll,
  };
}
