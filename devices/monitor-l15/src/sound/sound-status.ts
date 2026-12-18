import type { SoundStatus } from "@openresus/device-sdk";

import { lookupEntry, tableOf } from "../machine/lookup.js";

import type { ToneId, VoiceId } from "../machine/effects.js";

export type { SoundStatus } from "@openresus/device-sdk";

/** Every sound of MonitorL15: a tone or a voice prompt. */
export type SoundId = ToneId | VoiceId;

/**
 * The status of every sound of MonitorL15, the single source of what plays. It equals the
 * table of MonitorL15 in `docs/sounds.md` (a test compares them). A sound whose status is not
 * `verified` plays nothing and keeps its timing (L15-SND-012).
 */
export const SOUND_STATUS: Readonly<Record<SoundId, SoundStatus>> = {
  "voice-push-analyze": "verified",
  "voice-analyzing": "verified",
  "voice-motion": "verified",
  "voice-shock-advised": "verified",
  "voice-stand-clear-shock": "verified",
  "voice-no-shock-advised": "verified",
  "voice-start-cpr": "verified",
  "voice-connect-electrodes": "verified",
  "voice-ventilate": "verified",
  "voice-ventilate-once": "verified",
  "voice-replace-battery": "verified",
  "voice-check-pulse": "verified",
  "voice-if-no-pulse-start-cpr": "verified",
  "voice-if-no-pulse-push-analyze": "verified",
  "voice-witnessed-arrest": "verified",
  "voice-enter-manual-mode": "verified",
  "tone-power-on": "verified",
  "tone-charging": "verified",
  "tone-charged": "verified",
  "tone-alert": "verified",
  "tone-qrs": "verified",
  "tone-spo2-pulse": "unsure",
  "tone-metronome-tock": "verified",
  "tone-priority1": "verified",
  "tone-priority2": "verified",
  "tone-priority3": "verified",
  "tone-apnea-onset": "verified",
};

const STATUS_TABLE: ReadonlyMap<string, SoundStatus> = tableOf(SOUND_STATUS);

/**
 * The status of one sound in {@link SOUND_STATUS}.
 *
 * @param id - The tone or voice prompt.
 * @returns Its status.
 */
export function statusOfSound(id: SoundId): SoundStatus {
  return lookupEntry(STATUS_TABLE, id);
}
