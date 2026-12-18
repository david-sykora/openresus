import { parseEcgInput } from "./ecg-input.js";
import { renderLeads } from "./ecg-render.js";

import type { EcgSampleInput } from "./ecg-input.js";

/**
 * Samples the ECG of a rhythm in one lead: voltages in millivolts for the
 * window `[t0Ms, t0Ms + count / sampleRateHz)`, 250 samples per second unless
 * the input says otherwise.
 *
 * The result is a function of session time alone: any window gives the same
 * values for the same times (to floating point precision), so a device can ask
 * for any chunk in any order. Beats come from the beat schedule of the rhythm
 * (`createBeatSchedule`) drawn with the beat templates; ventricular
 * fibrillation, flutter waves, fibrillatory waves and the baseline wander of
 * asystole are continuous generators; overlays (compressions, motion, mains
 * noise, paced complexes and markers, shock artefact) are added on top. With
 * `previousRhythm` the signal changes smoothly into the new rhythm at the next
 * beat boundary (see `planCrossFade`). With `pathology` (the snapshot's `ecgPathology`) the ST, T and
 * Q/R layers of the preset are added to the beats conducted from the atria; without one, or
 * with the preset `none`, the rhythm is drawn alone. The ECG is drawn as a heart vector and the lead
 * is its projection on the lead vector (`LEAD_VECTORS`); `sampleEcgLeads` draws several leads from one
 * vector and gives the same samples for each of them.
 *
 * @param input - Rhythm, lead, window and overlays.
 * @returns The samples.
 * @throws {WaveformError} `INVALID_SAMPLE_INPUT` for invalid input, and the errors of
 *   `createBeatSchedule` for a rhythm that cannot be scheduled.
 */
export function sampleEcg(input: EcgSampleInput): Float32Array {
  const parsed = parseEcgInput(input);
  return Float32Array.from(renderLeads(parsed, [parsed.lead]).at(0) ?? new Float64Array(0));
}
