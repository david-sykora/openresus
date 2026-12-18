import type { SweepConfig, SweepSampler } from "@openresus/device-sdk/sweep";
import type { DashedInterval } from "@openresus/device-sdk/twelve-lead";
import { ECG_LEADS, ECG_SAMPLE_RATE_HZ } from "@openresus/waveforms";

import { ERASE_GAP_PX, PX_PER_MM, TRACE_LINE_PX } from "./sweep.js";
import { BASELINE_FROM_TOP, PX_PER_MV, SWEEP_PX_PER_S } from "./twelve-lead-layout.js";
import { STEP_MS } from "./twelve-lead-source.js";

import type { LeadName } from "../ecg-lead-table.js";
import type { TraceCell } from "./twelve-lead-layout.js";
import type { LeadSource } from "./twelve-lead-source.js";

/** Whether a time lies in one of the periods (`fromMs` inclusive, `toMs` exclusive). */
export function inPeriods(periods: readonly DashedInterval[], timeMs: number): boolean {
  return periods.some((period) => timeMs >= period.fromMs && timeMs < period.toMs);
}

/**
 * The sampler of a cell (B8-L12-010, B8-ECG-018): the px of the lead from the shared re-sample of the
 * history, 1 mV being 34 px, and the baseline (0) where the lead has no signal, which is the flat
 * line of the ECG rows. A sample depends on its time only, so the sweep draws the same picture
 * whatever the frames are.
 *
 * @param source - The shared source of the cells.
 * @param lead - The lead of the cell.
 * @returns The sampler.
 */
export function createLeadSampler(source: LeadSource, lead: LeadName): SweepSampler {
  const index = ECG_LEADS.indexOf(lead);
  return (t0Ms, count) => {
    const first = Math.round(t0Ms / STEP_MS);
    const range = source.read(first, count);
    const raw = range.samples.at(index);
    const periods = range.dashed.at(index) ?? [];
    const offset = first - range.firstIndex;
    return Array.from({ length: count }, (_unused, at) =>
      inPeriods(periods, (first + at) * STEP_MS) ? 0 : (raw?.at(offset + at) ?? 0) * PX_PER_MV,
    );
  };
}

/**
 * The sweep of one cell of the live view (B8-L12-008, B8-L12-010): the SDK sweep over the box of the
 * cell at the speed of one column per 2.5 s, written from the left edge at `originMs` and continued
 * as an erase bar (OQ-1490).
 *
 * @param cell - The cell.
 * @param colour - The CSS colour of the trace.
 * @param originMs - The clock time at which the write point is at the left edge.
 * @param sample - The sampler of the lead of the cell.
 * @returns The configuration for the sweep canvas.
 */
export function cellSweepConfigOf(
  cell: TraceCell,
  colour: string,
  originMs: number,
  sample: SweepSampler,
): SweepConfig {
  const { box } = cell;
  return {
    rect: { x: box.left, y: box.top, width: box.width, height: box.height },
    pxPerMm: PX_PER_MM,
    speedMmPerS: SWEEP_PX_PER_S / PX_PER_MM,
    sampleRateHz: ECG_SAMPLE_RATE_HZ,
    sample,
    mapping: { gainPxPerUnit: 1, baselineY: BASELINE_FROM_TOP, minY: 0, maxY: box.height - 1 },
    eraseGapPx: ERASE_GAP_PX,
    lineWidth: TRACE_LINE_PX,
    colour,
    originMs,
    disconnected: false,
    baseline: { dash: { dashPx: 2, gapPx: 2 }, lineWidth: TRACE_LINE_PX, colour },
  };
}
