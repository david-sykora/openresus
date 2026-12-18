import { isAudible } from "@openresus/device-sdk";
import type { SoundStatus } from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";
import { TONE_IDS } from "./tone-table.js";
import { VOICE_IDS } from "./voice-table.js";

import type { ToneId } from "./tone-table.js";
import type { VoiceId } from "./voice-table.js";

export type { SoundStatus } from "@openresus/device-sdk";

/** A tone or a voice prompt of the device. */
export type SoundId = ToneId | VoiceId;

/** Every sound id: the twelve tones, then the eleven voice prompts. */
export const SOUND_IDS: readonly SoundId[] = [...TONE_IDS, ...VOICE_IDS];

/**
 * The status of every sound of MonitorD3 (FD-02, D3-SND-003), the single source of what plays. It
 * equals the `## MonitorD3` section of `docs/sounds.md` (a test compares them). A sound whose
 * status is not `verified` is planned like any other and sends nothing to the audio service
 * (D3-SND-002): three tones are `unsure`, and the eleven voice prompts are `unsure` because no
 * audio file exists (OQ-2384 to OQ-2394).
 */
export const SOUND_STATUS: Readonly<Record<SoundId, SoundStatus>> = {
  "tone-key": "verified",
  "tone-startup": "verified",
  "tone-charging": "verified",
  "tone-charge-done": "verified",
  "tone-alarm-high": "verified",
  "tone-alarm-medium": "verified",
  "tone-alarm-low": "verified",
  "tone-alarm-reminder": "unsure",
  "tone-qrs": "verified",
  "tone-pulse": "unsure",
  "tone-nibp-done": "unsure",
  "tone-metronome": "verified",
  "voice-connect-cable": "unsure",
  "voice-apply-pads": "unsure",
  "voice-analyzing": "unsure",
  "voice-shock-advised": "unsure",
  "voice-press-shock": "unsure",
  "voice-shock-delivered": "unsure",
  "voice-no-shock": "unsure",
  "voice-paused-cpr": "unsure",
  "voice-nsa-monitor": "unsure",
  "voice-impedance-high": "unsure",
  "voice-ventilate": "unsure",
};

/**
 * The status of one sound in {@link SOUND_STATUS}.
 *
 * @param id - The sound.
 * @returns Its status.
 */
export function statusOfSound(id: SoundId): SoundStatus {
  return entryOf(SOUND_STATUS, id);
}

/**
 * Whether a sound reaches the audio service (D3-SND-002).
 *
 * @param id - The sound.
 * @param status - The status of a sound; the manifest {@link statusOfSound} when omitted.
 * @returns `true` when its status is `verified`.
 */
export function isSoundAudible(
  id: SoundId,
  status: (id: SoundId) => SoundStatus = statusOfSound,
): boolean {
  return isAudible(status(id));
}
