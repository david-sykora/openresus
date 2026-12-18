import { isAudible } from "@openresus/device-sdk";
import type { SoundStatus } from "@openresus/device-sdk";

import { entryOf } from "../lookup.js";

import type { ToneId } from "./tone-table.js";

export type { SoundStatus } from "@openresus/device-sdk";

/**
 * The status of every sound of MonitorB8 (B8-SND-024), the single source of what plays. It
 * equals the `## MonitorB8` section of `docs/sounds.md` (a test compares them). A tone whose status
 * is not `verified` is planned like any other and sends nothing to the audio service (B8-SND-002).
 */
export const SOUND_STATUS: Readonly<Record<ToneId, SoundStatus>> = {
  "tone-alarm-high": "verified",
  "tone-alarm-medium": "verified",
  "tone-alarm-low": "verified",
  "tone-alarm-reminder": "unsure",
  "tone-beat": "unsure",
  "tone-pulse": "unsure",
  "tone-nibp-done": "verified",
  "tone-startup": "unsure",
  "tone-power-fail": "unsure",
  "tone-touch": "unsure",
};

/**
 * The status of one sound in {@link SOUND_STATUS}.
 *
 * @param id - The tone.
 * @returns Its status.
 */
export function statusOfSound(id: ToneId): SoundStatus {
  return entryOf(SOUND_STATUS, id);
}

/**
 * Whether a tone reaches the audio service (B8-SND-002).
 *
 * @param id - The tone.
 * @param status - The status of a tone; the manifest {@link statusOfSound} when omitted.
 * @returns `true` when its status is `verified`.
 */
export function isToneAudible(
  id: ToneId,
  status: (id: ToneId) => SoundStatus = statusOfSound,
): boolean {
  return isAudible(status(id));
}
