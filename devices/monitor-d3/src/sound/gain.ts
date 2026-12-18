import { entryOf } from "../lookup.js";

/** A step volume of the device: `High`, `Med` or `Low` (charge tone and voice settings, D3-SND-018). */
export type VolumeLevel = "high" | "med" | "low";

/**
 * A volume of the device: a whole step from 0 (silent) to 10, or one of the three-step levels
 * (D3-SND-018).
 */
export type SoundVolume = number | VolumeLevel;

/** The step the linear amplitude is relative to: the device maximum (D3-SND-018, OQ-2370). */
const MAXIMUM_STEP = 10;

/** The gain of a sound that has no setting and of a special alarm: the device maximum (D3-SND-012). */
export const MAXIMUM_GAIN = 1;

/** The gain of each three-step level (D3-SND-018). */
const LEVEL_GAIN: Readonly<Record<VolumeLevel, number>> = { high: 1, med: 0.6, low: 0.3 };

/**
 * Maps a volume to the amplitude relative to the device maximum: `n / 10` for a step from 0 to 10,
 * where 0 is silent, and 1.0, 0.6 and 0.3 for `High`, `Med` and `Low` (D3-SND-018, OQ-2370). A step
 * outside 0 to 10 is held at the nearest end.
 *
 * @param volume - The volume.
 * @returns The gain from 0 to 1.
 */
export function gainOfVolume(volume: SoundVolume): number {
  if (typeof volume === "string") {
    return entryOf(LEVEL_GAIN, volume);
  }
  return Math.min(Math.max(volume / MAXIMUM_STEP, 0), MAXIMUM_GAIN);
}
