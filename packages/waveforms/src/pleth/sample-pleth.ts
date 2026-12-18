import { createSampleGrid, timeOfSample } from "../ecg/sample-grid.js";
import { createCompressionTrain } from "../pulse/compression-push.js";
import { beatStateAt } from "../pulse/pulse-beats.js";
import { planBeatsForGrid } from "../pulse/pulse-plan.js";
import { PLETH_DELAY_MS, PLETH_PROFILE } from "../pulse/pulse-profiles.js";
import { parsePlethInput } from "./pleth-input.js";

import type { PlethSampleInput } from "./pleth-input.js";

/**
 * Pulse height of a compression at CPR quality 1 in percent of the perfusion
 * index scale. A textbook-typical small value: compressions move the blood in
 * the finger a little, far less than a heartbeat does.
 */
export const CPR_PLETH_HEIGHT = 0.5;

/**
 * Samples the pleth in perfusion index units (percent): 0 at the foot of the
 * pulse, the perfusion index at its peak.
 *
 * There is one pulse for every beat that perfuses (every QRS of a perfusing
 * rhythm, and every captured paced complex when the heart contracts after
 * capture), starting 200 ms after the QRS onset: an upstroke in 0.15 of the beat,
 * a dicrotic notch on the downslope and a nearly linear decline to the foot. A
 * rhythm without output (the category `nonPerfusing`), a perfusion index of 0
 * or `null` give a flat trace. With `cpr` every compression gives a pulse of
 * {@link CPR_PLETH_HEIGHT} times the quality; where beats and compressions
 * overlap the higher of the two counts.
 *
 * The result is a closed form of session time: any window, asked in any order
 * or in parts, gives the same samples (within the float precision).
 *
 * @param input - Rhythm, perfusion index, window and overlays.
 * @returns The samples, 100 per second unless `sampleRateHz` says otherwise.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` for invalid input, and the errors of
 *   `createBeatSchedule` for a rhythm that cannot be scheduled.
 */
export function samplePleth(input: PlethSampleInput): Float32Array {
  const parsed = parsePlethInput(input);
  if (parsed.count === 0) {
    return new Float32Array(0);
  }
  const grid = createSampleGrid(parsed.t0Ms, parsed.count, parsed.sampleRateHz);
  const beats = planBeatsForGrid(parsed, grid, PLETH_DELAY_MS);
  const compressions =
    parsed.cpr === undefined ? undefined : createCompressionTrain(parsed.rhythm.seed, parsed.cpr);
  const height = parsed.perfusionIndex ?? 0;
  return Float32Array.from({ length: parsed.count }, (_, index) => {
    const pulseTimeMs = timeOfSample(grid, index) - PLETH_DELAY_MS;
    const pulse = height * beatStateAt(beats, PLETH_PROFILE, pulseTimeMs).fraction;
    const push = (compressions?.valueAt(pulseTimeMs) ?? 0) * CPR_PLETH_HEIGHT;
    return Math.max(pulse, push);
  });
}
