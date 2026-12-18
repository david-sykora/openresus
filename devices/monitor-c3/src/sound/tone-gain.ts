import { MAXIMUM_GAIN, gainOfVolume } from "./gain.js";

import type { Volumes } from "./gain.js";
import type { ToneId } from "./tone-table.js";

/**
 * The gain of a tone by its volume source: the metronome clicks follow the compression volume, the
 * ventilation cue the ventilation volume, the QRS/pulse tone the QRS/PT step; the ready, charging
 * and start-up tones have no setting and play at the device maximum (SN08, C3-SND-015, C3-SND-019).
 *
 * @param id - The tone.
 * @param volumes - The volumes of the mission.
 * @returns The gain from 0 (silent) to 1.
 */
export function toneGainOf(id: ToneId, volumes: Volumes): number {
  switch (id) {
    case "tone-metronome":
    case "tone-metronome-high":
      return gainOfVolume(volumes.compression);
    case "tone-ventilation":
      return gainOfVolume(volumes.ventilation);
    case "tone-qrs":
      return gainOfVolume(volumes.qrs);
    case "tone-ready":
    case "tone-charging":
    case "tone-startup":
      return MAXIMUM_GAIN;
  }
}
