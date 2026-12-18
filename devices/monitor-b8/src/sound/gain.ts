/** A volume of the device: a whole step from 0 (silent) to 10 (B8-SND-019). */
export type Volume = number;

/** The step the linear amplitude is relative to: the device maximum (B8-SND-019, OQ-1353). */
const MAXIMUM_STEP = 10;

/** The gain of a sound that has no setting: the device maximum (B8-SND-017). */
export const MAXIMUM_GAIN = 1;

/**
 * Maps a volume to the amplitude relative to the device maximum: `n / 10`, 0 is silent
 * (B8-SND-019, OQ-1353). A value outside 0 to 10 is held at the nearest end.
 *
 * @param volume - The volume step.
 * @returns The gain from 0 to 1.
 */
export function gainOfVolume(volume: Volume): number {
  return Math.min(Math.max(volume / MAXIMUM_STEP, 0), MAXIMUM_GAIN);
}
