import type { AudioService, ToneDefinition } from "@openresus/device-sdk";

import { isSoundAudible, statusOfSound } from "./sound-status.js";

import type { SoundId, SoundStatus } from "./sound-status.js";
import type { ToneId } from "./tone-table.js";

/** Plays and stops tones on the audio service, as far as their status allows (D3-SND-002). */
export interface TonePlayer {
  /**
   * Plays a tone at a gain: the own gain of the tone times the gain of the volume (D3-SND-018).
   * A `verified` tone at a gain above 0 reaches the audio service; an `unsure` tone and a volume of
   * 0 send nothing.
   */
  readonly play: (id: ToneId, tone: ToneDefinition, gain: number) => void;
  /** Stops a tone; an `unsure` tone has nothing to stop. */
  readonly stop: (id: ToneId) => void;
}

/**
 * The tone with its own gain times the gain of the volume (D3-SND-018).
 *
 * @param tone - The tone of the table.
 * @param gain - The gain of the volume, 0 to 1.
 * @returns The tone to play.
 */
function atGain(tone: ToneDefinition, gain: number): ToneDefinition {
  return { ...tone, gain: (tone.gain ?? 1) * gain };
}

/**
 * Creates the player of the tones of the tone table.
 *
 * @param audio - The audio service of the host.
 * @param status - The status of a sound; the manifest {@link statusOfSound} when omitted (FD-02).
 * @returns The player.
 */
export function createTonePlayer(
  audio: AudioService,
  status: (id: SoundId) => SoundStatus = statusOfSound,
): TonePlayer {
  return {
    play(id: ToneId, tone: ToneDefinition, gain: number): void {
      if (gain <= 0 || !isSoundAudible(id, status)) {
        return;
      }
      audio.playTone(atGain(tone, gain));
    },
    stop(id: ToneId): void {
      if (isSoundAudible(id, status)) {
        audio.stopTone(id);
      }
    },
  };
}
