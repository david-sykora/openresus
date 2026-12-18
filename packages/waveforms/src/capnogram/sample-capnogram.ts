import { createSampleGrid, timeOfSample } from "../ecg/sample-grid.js";
import { createCompressionTrain } from "../pulse/compression-push.js";
import { createBreathSchedule } from "./breath-schedule.js";
import { parseCapnogramInput } from "./capnogram-input.js";
import { breathFraction } from "./capnogram-shape.js";

import type { CompressionTrain } from "../pulse/compression-push.js";
import type { BreathSchedule } from "./breath-schedule.js";
import type { CapnogramSampleInput } from "./capnogram-input.js";

/**
 * Deepest dip of the plateau between two compressions at CPR quality 1, as a
 * share of the end-tidal CO2: the small oscillations of a capnogram during
 * compressions (a textbook-typical value). Without breaths a compression pulse
 * rises to the same share, so the trace does not look like breathing.
 */
export const CPR_PLATEAU_DIP_SHARE = 0.15;

/** The compression oscillation of the plateau: 1 at the peak of a compression, less between them. */
function plateauFactor(
  compressions: CompressionTrain | undefined,
  quality: number,
  timeMs: number,
): number {
  if (compressions === undefined) {
    return 1;
  }
  return 1 - CPR_PLATEAU_DIP_SHARE * Math.max(0, quality - compressions.valueAt(timeMs));
}

function ventilatedFraction(schedule: BreathSchedule, timeMs: number): number {
  const cycle = schedule.cycleAt(timeMs);
  return cycle === undefined
    ? 0
    : breathFraction(timeMs - cycle.startMs, cycle.endMs - cycle.startMs);
}

/**
 * Samples the capnogram in mmHg.
 *
 * Breaths come from the respiratory rate with a seeded jitter; each has a
 * baseline of 0, an S-shaped upstroke, a plateau that rises linearly and ends at
 * the end-tidal CO2 (the plateau is the EtCO2 of the snapshot) and a downstroke
 * with a rounded foot (see `capnogram-shape.ts` for the times).
 * With `cpr` the plateau carries small dips between the compressions, scaled by
 * the quality. A patient that does not breathe (`rr` of 0 or `null`) during
 * compressions still moves a little gas with every compression: each is a small
 * pulse that peaks at {@link CPR_PLATEAU_DIP_SHARE} of the end-tidal CO2 and
 * returns to 0 between compressions. Without breaths and without
 * compressions, or with an end-tidal CO2 of 0 or `null`, the trace is flat at 0.
 *
 * The result is a closed form of session time: any window, asked in any order
 * or in parts, gives the same samples (within the float precision).
 *
 * @param input - Breathing, end-tidal CO2, window and compressions.
 * @returns The samples, 20 per second unless `sampleRateHz` says otherwise.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` for invalid input.
 */
export function sampleCapnogram(input: CapnogramSampleInput): Float32Array {
  const parsed = parseCapnogramInput(input);
  if (parsed.count === 0) {
    return new Float32Array(0);
  }
  const grid = createSampleGrid(parsed.t0Ms, parsed.count, parsed.sampleRateHz);
  const etco2 = parsed.etco2 ?? 0;
  const quality = parsed.cpr?.quality ?? 0;
  const compressions =
    parsed.cpr === undefined ? undefined : createCompressionTrain(parsed.seed, parsed.cpr);
  const schedule =
    parsed.rr === null || parsed.rr <= 0
      ? undefined
      : createBreathSchedule({ seed: parsed.seed, startedAtMs: parsed.startedAtMs, rr: parsed.rr });
  return Float32Array.from({ length: parsed.count }, (_, index) => {
    const timeMs = timeOfSample(grid, index);
    if (schedule !== undefined) {
      return (
        etco2 * ventilatedFraction(schedule, timeMs) * plateauFactor(compressions, quality, timeMs)
      );
    }
    return compressions === undefined || quality <= 0
      ? 0
      : etco2 * CPR_PLATEAU_DIP_SHARE * Math.min(1, compressions.valueAt(timeMs) / quality);
  });
}
