import { gainOfVolume } from "./gain.js";

import type { PlayToneEffect } from "./tone-engine.js";

/**
 * The completed tone of a NIBP result (B8-NBP-029, B8-SND-013, B8-SND-019) and the preview of a
 * change of `Completed NIBP Volume` (B8-SND-014, B8-NBP-072): `tone-nibp-done` once at the linear
 * amplitude `n / 10`; volume 0 plays nothing. The audio service gets it because the tone is
 * `verified` (B8-SND-002).
 *
 * @param volume - `Completed NIBP Volume`, 0 to 10.
 * @returns The effect, or `undefined` for volume 0.
 */
export function nibpDoneTone(volume: number): PlayToneEffect | undefined {
  const gain = gainOfVolume(volume);
  return gain > 0 ? { type: "playTone", id: "tone-nibp-done", gain } : undefined;
}
