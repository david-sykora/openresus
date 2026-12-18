import type { SweepSampler } from "@openresus/device-sdk/sweep";
import type { DashedInterval } from "@openresus/device-sdk/twelve-lead";
import { ECG_LEADS } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { ECG12_ALT_LOW_PASS_HZ } from "../../ecg12/index.js";
import { ECG_RATE_HZ, MOVING_AVERAGE_3DB } from "../curve-samplers.js";
import { ECG12_STEP_MS } from "./ecg12-source.js";

import type { Ecg12LowPassHz } from "../../ecg12/index.js";
import type { PreviewRange, PreviewSource } from "./ecg12-source.js";

/**
 * The 40 Hz drawing of `Filter` averages this many samples at the rate of the cells: the moving
 * average of N samples has its 3 dB point at 0.443 x rate / N, which is 40 Hz for 2.8 samples, so 3
 * samples (the rule of C3-ECG-016 and OQ-585 for the 20 Hz filter; OQ-846).
 */
export const ECG12_FILTER_40HZ_SAMPLES = Math.round(
  (MOVING_AVERAGE_3DB * ECG_RATE_HZ) / ECG12_ALT_LOW_PASS_HZ,
);

/** The number of samples a trailing average of the drawing reaches back: none for the 150 Hz band. */
export function filterLag(lowPassHz: Ecg12LowPassHz): number {
  return lowPassHz === ECG12_ALT_LOW_PASS_HZ ? ECG12_FILTER_40HZ_SAMPLES - 1 : 0;
}

/**
 * The samples of a range as the drawing shows them: with a lag of `n`, the trailing average of the
 * sample and the `n` before it, where only samples from `firstValid` on count (the first samples of
 * a frozen window, or the first of the history, average the samples that exist; OQ-846).
 *
 * @param raw - The samples of the lead.
 * @param firstValid - The index of the first sample that exists.
 * @param lag - How many samples the average reaches back.
 * @param from - The index of the first sample to return.
 * @param count - The number of samples to return.
 * @returns The averaged samples.
 */
export function averagedSamples(
  raw: Float32Array,
  firstValid: number,
  lag: number,
  from: number,
  count: number,
): readonly number[] {
  return Array.from({ length: count }, (_unused, offset) => {
    const index = from + offset;
    const start = Math.max(firstValid, index - lag);
    let sum = 0;
    for (let at = start; at <= index; at += 1) {
      sum += raw.at(at) ?? 0;
    }
    return index < start ? 0 : sum / (index - start + 1);
  });
}

/** Whether a time lies in one of the periods (`fromMs` inclusive, `toMs` exclusive). */
export function inPeriods(periods: readonly DashedInterval[], timeMs: number): boolean {
  return periods.some((period) => timeMs >= period.fromMs && timeMs < period.toMs);
}

/** The place of a lead in the order of `ECG_LEADS`. */
export function leadIndexOf(lead: EcgLead): number {
  return ECG_LEADS.indexOf(lead);
}

/** The samples of a lead in a request: 0 where the lead has no signal, the average of the lag otherwise. */
function drawnFrom(
  range: PreviewRange,
  lead: EcgLead,
  first: number,
  count: number,
  lag: number,
): readonly number[] {
  const index = leadIndexOf(lead);
  const raw = range.samples.at(index) ?? new Float32Array(range.count);
  const periods = range.dashed.at(index) ?? [];
  const offset = first - range.firstIndex;
  const averaged = averagedSamples(raw, range.uncovered, lag, offset, count);
  return averaged.map((value, at) => {
    const dark = offset + at < range.uncovered || inPeriods(periods, (first + at) * ECG12_STEP_MS);
    return dark ? 0 : value;
  });
}

/**
 * The sampler of a cell of the preview (C3-L12-012, C3-L12-018, C3-L12-019): the millivolts of the
 * lead from the shared re-sample of the history, through the trailing average while the low pass is
 * 40 Hz (OQ-846), and 0 where the lead has no signal (the overlay turns that stretch into dots,
 * C3-L12-019, OQ-847). A sample depends on its time only, so the sweep draws the same picture
 * whatever the frames are.
 *
 * @param source - The shared source of the twelve cells.
 * @param lead - The lead of the cell.
 * @param lowPassHz - The low pass in force.
 * @returns The sampler.
 */
export function createPreviewSampler(
  source: PreviewSource,
  lead: EcgLead,
  lowPassHz: Ecg12LowPassHz,
): SweepSampler {
  const lag = filterLag(lowPassHz);
  return (t0Ms, count) => {
    const first = Math.round(t0Ms / ECG12_STEP_MS);
    const range = source.read(first - lag, count + lag);
    return drawnFrom(range, lead, first, count, lag);
  };
}
