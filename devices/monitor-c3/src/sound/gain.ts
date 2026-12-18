/**
 * A volume as the device offers it: the steps 3 to 10 of the setup, the steps 4, 6, 8 and 10 of the
 * QRS/PT softkey, or `off` (C3-SND-015, C3-SND-018).
 */
export type Volume = number | "off";

/** The step the linear amplitude is relative to: the device maximum (C3-SND-018). */
const MAXIMUM_STEP = 10;

/** The gain of a sound that has no setting: the device maximum (C3-SND-019, OQ-781). */
export const MAXIMUM_GAIN = 1;

/**
 * Maps a volume step to the amplitude relative to the device maximum: `n / 10`, `off` is silent
 * (C3-SND-018, OQ-782).
 *
 * @param volume - The volume step or `off`.
 * @returns The gain from 0 to 1.
 */
export function gainOfVolume(volume: Volume): number {
  if (volume === "off") {
    return 0;
  }
  return Math.min(Math.max(volume / MAXIMUM_STEP, 0), MAXIMUM_GAIN);
}

/** The volumes the mission can change (C3-SND-015); the voice volume is read from the setup. */
export interface Volumes {
  readonly compression: Volume;
  readonly ventilation: Volume;
  /** The QRS/PT step; `off` at every switch-on (MD-9, C3-SND-006). */
  readonly qrs: Volume;
}
