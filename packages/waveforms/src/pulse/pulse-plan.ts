import { endOfGrid } from "../ecg/sample-grid.js";
import { PULSE_REACH_BACK_MS, PULSE_REACH_FORWARD_MS, beatsFromOnsets } from "./pulse-beats.js";
import { planPulseOnsets } from "./pulse-onsets.js";

import type { SampleGrid } from "../ecg/sample-grid.js";
import type { PulseBeat } from "./pulse-beats.js";
import type { PulseSource } from "./pulse-input.js";

/**
 * The beats that can shape the pulses of a window of samples: those within the
 * reach of {@link PULSE_REACH_BACK_MS} before and {@link PULSE_REACH_FORWARD_MS}
 * after it, so every window gives a sample the same beats around it.
 *
 * @param source - Rhythm, previous rhythm and pacing.
 * @param grid - The times of the samples.
 * @param delayMs - Delay of the pulse after its QRS onset in milliseconds.
 * @returns The beats in ascending order.
 */
export function planBeatsForGrid(
  source: PulseSource,
  grid: SampleGrid,
  delayMs: number,
): readonly PulseBeat[] {
  return beatsFromOnsets(
    planPulseOnsets(source, {
      fromMs: grid.startMs - delayMs - PULSE_REACH_BACK_MS,
      toMs: endOfGrid(grid) - delayMs + PULSE_REACH_FORWARD_MS,
    }),
  );
}
