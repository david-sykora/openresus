import type { AudioService, ToneDefinition } from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";
import { isToneAudible, statusOfSound } from "./sound-status.js";
import { atPitch } from "./tone-pitch.js";
import { TONES } from "./tone-table.js";

import type { SoundStatus } from "./sound-status.js";
import type { ToneId } from "./tone-table.js";

/** Plays and stops tones on the audio service, as far as their status allows (B8-SND-002). */
export interface TonePlayer {
  /**
   * Plays a tone at a gain: the own gain of the tone times the gain of the volume (B8-SND-019).
   * A `verified` tone at a gain above 0 reaches the audio service; an `unsure` tone and a volume of
   * 0 send nothing.
   */
  readonly play: (id: ToneId, gain: number, pitchHz?: number, once?: boolean) => void;
  /** Stops a tone; an `unsure` tone has nothing to stop. */
  readonly stop: (id: ToneId) => void;
  /**
   * Plays one pass of a tone as a volume preview (B8-SND-014) under an ID of its own, so that it
   * sounds beside a running alarm tone of the same table entry and does not replace it (OQ-1423).
   */
  readonly preview: (id: ToneId, gain: number) => void;
  /** Stops the preview of a tone. */
  readonly stopPreview: (id: ToneId) => void;
}

/**
 * The ID under which the audio service plays the preview of a tone.
 *
 * @param id - The tone of the table.
 * @returns The ID of its preview, for example `tone-alarm-medium-preview`.
 */
export function previewIdOf(id: ToneId): string {
  return `${id}-preview`;
}

/**
 * The tone with its own gain times the gain of the volume (B8-SND-019).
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
 * @param status - The status of a tone; the manifest {@link statusOfSound} when omitted.
 * @returns The player.
 */
export function createTonePlayer(
  audio: AudioService,
  status: (id: ToneId) => SoundStatus = statusOfSound,
): TonePlayer {
  return {
    play(id: ToneId, gain: number, pitchHz?: number, once?: boolean): void {
      if (gain <= 0 || !isToneAudible(id, status)) {
        return;
      }
      const tone = atGain(atPitch(entryOf(TONES, id), pitchHz), gain);
      audio.playTone(once === true ? { ...tone, repeat: 1 } : tone);
    },
    stop(id: ToneId): void {
      if (isToneAudible(id, status)) {
        audio.stopTone(id);
      }
    },
    preview(id: ToneId, gain: number): void {
      if (gain <= 0 || !isToneAudible(id, status)) {
        return;
      }
      const tone = atGain(entryOf(TONES, id), gain);
      audio.playTone({ ...tone, id: previewIdOf(id), repeat: 1 });
    },
    stopPreview(id: ToneId): void {
      if (isToneAudible(id, status)) {
        audio.stopTone(previewIdOf(id));
      }
    },
  };
}
