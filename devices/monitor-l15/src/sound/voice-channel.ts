import { isAudible, tonePassDurationMs } from "@openresus/device-sdk";
import type { AudioService, Clock } from "@openresus/device-sdk";
import type { TimerHandle } from "@openresus/kernel";

import { statusOfSound } from "./sound-status.js";
import { gainOfStep, toneDefinition } from "./tones.js";
import { voiceUrl } from "./voice-files.js";

import type { VoiceId } from "../machine/effects.js";
import type { SoundId, SoundStatus } from "./sound-status.js";
import type { ToneVolumes } from "./tones.js";
import type { VoicePack } from "./voice-files.js";

/** ID of the one sample channel voice prompts play on: a new prompt replaces the playing one (L15-SND-003). */
export const VOICE_SAMPLE_ID = "voice";

/** Dependencies of the voice channel. */
export interface VoiceChannelOptions {
  /** The audio service of the device context. */
  readonly audio: AudioService;
  /** Injected clock; the alert-to-voice delay runs on it (L15-SND-007). */
  readonly clock: Clock;
  /** The locale of the device; read at every prompt, so a language change applies at once. */
  readonly locale: () => string;
  /** Voice packs; defaults to the packs of the device. */
  readonly packs?: ReadonlyMap<string, VoicePack>;
  /** The status of a sound; defaults to the manifest {@link statusOfSound}. */
  readonly status?: (id: SoundId) => SoundStatus;
}

/** Plays voice prompts one at a time, each after the alert tone. */
export interface VoiceChannel {
  /** Plays a prompt at the volumes given, cancelling the one that is playing. */
  play(id: VoiceId, volumes: ToneVolumes): void;
  /** Stops the prompt that is playing or waiting for the end of its alert tone. */
  stop(): void;
}

function ignoreSampleFailure(): void {
  // A sample that cannot be loaded or played leaves the prompt silent; the alert tone has sounded.
}

/**
 * Creates the voice channel (L15-SND-002, L15-SND-003, L15-SND-006).
 *
 * - A prompt is preceded by `tone-alert` with a 140 ms silence; the voice
 *   starts when that pass is over, scheduled on the injected clock. A prompt
 *   without a recording plays the alert alone.
 * - Prompts do not overlap: a new prompt cancels the playing one, except that
 *   `voice-analyzing` is not interrupted by its own repeats. The audio service
 *   gives no notice when a recording ends, so a prompt counts as playing until
 *   another prompt or `stop` replaces it (OQ-253).
 * - A prompt at alarm volume 0 is not played.
 * - A prompt whose status is not `verified` loads and plays no recording, but keeps its
 *   alert tone, its gap and its place in the channel (L15-SND-012).
 *
 * @param options - The audio service, clock, locale and packs.
 * @returns The channel.
 */
export function createVoiceChannel(options: VoiceChannelOptions): VoiceChannel {
  const { audio, clock } = options;
  const status = options.status ?? statusOfSound;
  let current: VoiceId | undefined;
  let pending: TimerHandle | undefined;

  const stop = (): void => {
    if (pending !== undefined) {
      clock.clearTimeout(pending);
      pending = undefined;
    }
    audio.stopSample(VOICE_SAMPLE_ID);
    current = undefined;
  };

  const play = (id: VoiceId, volumes: ToneVolumes): void => {
    if (id === "voice-analyzing" && current === id) {
      return;
    }
    stop();
    const url = voiceUrl(options.locale(), id, options.packs);
    const alert = toneDefinition({ id: "tone-alert", volumes, voiceFollows: url !== undefined });
    if (alert === undefined || alert.gain === 0) {
      return;
    }
    if (isAudible(status("tone-alert"))) {
      audio.playTone(alert);
    }
    if (url !== undefined) {
      current = id;
      pending = clock.setTimeout(() => {
        pending = undefined;
        if (isAudible(status(id))) {
          audio
            .playSample(url, { id: VOICE_SAMPLE_ID, volume: gainOfStep(volumes.alarm) })
            .catch(ignoreSampleFailure);
        }
      }, tonePassDurationMs(alert));
    }
  };

  return { play, stop };
}
