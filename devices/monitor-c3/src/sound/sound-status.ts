import type { SoundStatus } from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";

import type { ToneId } from "./tone-table.js";
import type { VoiceId } from "./voice-files.js";

export type { SoundStatus } from "@openresus/device-sdk";

/** Every sound of MonitorC3 that has an id in the code: a tone or a voice prompt. */
export type SoundId = ToneId | VoiceId;

/**
 * The status of every sound of MonitorC3 (FD-02), the single source of what plays. It equals the
 * table of MonitorC3 in `docs/sounds.md` (a test compares them). A sound whose status is not
 * `verified` plays nothing and keeps its timing (C3-SND-024): the machine still queues the prompt,
 * counts its length and moves its statechart as before.
 */
export const SOUND_STATUS: Readonly<Record<SoundId, SoundStatus>> = {
  "voice-press-analyse": "verified",
  "voice-do-not-touch-analysing": "verified",
  "voice-deliver-shock": "verified",
  "voice-shock-performed": "verified",
  "voice-perform-cpr": "verified",
  "voice-shock-not-recommended": "verified",
  "voice-assess-heart-rhythm": "verified",
  "tone-ready": "verified",
  "tone-charging": "verified",
  "tone-metronome": "verified",
  "tone-metronome-high": "verified",
  "tone-ventilation": "verified",
  "tone-qrs": "verified",
  "tone-startup": "unsure",
};

/**
 * The status of one sound in {@link SOUND_STATUS}.
 *
 * @param id - The tone or voice prompt.
 * @returns Its status.
 */
export function statusOfSound(id: SoundId): SoundStatus {
  return entryOf(SOUND_STATUS, id);
}
