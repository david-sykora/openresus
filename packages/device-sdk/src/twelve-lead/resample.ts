import { ECG_LEADS, sampleEcgLeads } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { overlaysOf } from "./signal-overlays.js";
import { TwelveLeadError } from "./twelve-lead-error.js";
import { RECORD_SAMPLE_RATE_HZ } from "./twelve-lead-types.js";

import type {
  LeadOffInterval,
  TwelveLeadRecord,
  TwelveLeadSegment,
  TwelveLeadSignal,
} from "./twelve-lead-types.js";

const MS_PER_SECOND = 1000;

/** Rounding slack for a boundary that lies on the sample grid: in samples in `indexAt`, in milliseconds in `checkRange`. */
const GRID_SLACK = 1e-9;

/** The part of a sampled range to draw dashed: the lead was unusable, in session time. */
export interface DashedInterval {
  /** Start in milliseconds. */
  readonly fromMs: number;
  /** End in milliseconds, exclusive. */
  readonly toMs: number;
}

/** What {@link resampleSignal} draws: the first sample's time, the count and the rate. */
export interface ResampleRange {
  /** Session time of the first sample in milliseconds. */
  readonly t0Ms: number;
  /** Number of samples. */
  readonly count: number;
  /** Samples per second. */
  readonly sampleRateHz: number;
}

/** One lead of a re-sampled signal. */
export interface ResampledLead {
  /** The lead. */
  readonly lead: EcgLead;
  /** Voltages in millivolts, one per sample of the range. */
  readonly samples: Float32Array;
  /** The periods of the range in which the lead was unusable; the view draws a dashed baseline there (TL-08). */
  readonly dashed: readonly DashedInterval[];
}

/** A re-sampled signal: the twelve standard leads in the order of `ECG_LEADS`. */
export interface ResampledSignal extends ResampleRange {
  /** The leads. */
  readonly leads: readonly ResampledLead[];
}

function windowOf(signal: TwelveLeadSignal): DashedInterval {
  const first = signal.segments.at(0);
  const last = signal.segments.at(-1);
  if (first === undefined || last === undefined) {
    throw new TwelveLeadError("INVALID_RANGE", "The signal has no segment");
  }
  return { fromMs: first.fromMs, toMs: last.toMs };
}

function checkRange(signal: TwelveLeadSignal, range: ResampleRange): void {
  const window = windowOf(signal);
  const endMs = range.t0Ms + (range.count * MS_PER_SECOND) / range.sampleRateHz;
  const valid =
    Number.isInteger(range.count) &&
    range.count > 0 &&
    Number.isFinite(range.sampleRateHz) &&
    range.sampleRateHz > 0 &&
    Number.isFinite(range.t0Ms) &&
    range.t0Ms >= window.fromMs &&
    endMs <= window.toMs + GRID_SLACK;
  if (!valid) {
    throw new TwelveLeadError(
      "INVALID_RANGE",
      `The range of ${String(range.count)} samples at ${String(range.sampleRateHz)} Hz from ${String(range.t0Ms)} ms is not inside the window from ${String(window.fromMs)} to ${String(window.toMs)} ms`,
    );
  }
}

/** The index of the first sample at or after a time. */
function indexAt(range: ResampleRange, timeMs: number): number {
  const index = Math.ceil(
    ((timeMs - range.t0Ms) * range.sampleRateHz) / MS_PER_SECOND - GRID_SLACK,
  );
  return Math.min(Math.max(index, 0), range.count);
}

function drawSegment(
  signal: TwelveLeadSignal,
  segment: TwelveLeadSegment,
  range: ResampleRange,
  into: readonly Float32Array[],
): void {
  const first = indexAt(range, segment.fromMs);
  const end = indexAt(range, segment.toMs);
  if (end <= first) {
    return;
  }
  const drawn = sampleEcgLeads({
    rhythm: segment.rhythm,
    pathology: segment.ecgPathology,
    leads: [...ECG_LEADS],
    t0Ms: range.t0Ms + (first * MS_PER_SECOND) / range.sampleRateHz,
    count: end - first,
    sampleRateHz: range.sampleRateHz,
    overlays: overlaysOf(signal, segment),
  });
  drawn.samples.forEach((samples, lead) => {
    into.at(lead)?.set(samples, first);
  });
}

function dashedOf(
  intervals: readonly LeadOffInterval[],
  lead: EcgLead,
  range: ResampleRange,
): readonly DashedInterval[] {
  const endMs = range.t0Ms + (range.count * MS_PER_SECOND) / range.sampleRateHz;
  return intervals
    .filter((interval) => interval.lead === lead)
    .map((interval) => ({
      fromMs: Math.max(interval.fromMs, range.t0Ms),
      toMs: Math.min(interval.toMs, endMs),
    }))
    .filter((interval) => interval.fromMs < interval.toMs);
}

/**
 * Draws a part of a frozen signal in the twelve standard leads (ADR 0018, one history and one
 * re-sampler): segment by segment with the waveform engine's `sampleEcgLeads`, with the input in
 * force at each time and no `previousRhythm`, the pathology, the pace pulses with their recorded
 * capture and their spikes (TL-09), the shocks, the mains frequency, compressions, motion and
 * noise of the device. Lead II equals `sampleEcg` for the same inputs within 1e-6 mV, and the
 * result for a window with a change equals the concatenation of the calls per segment.
 *
 * @param signal - The frozen signal.
 * @param range - First sample time, count and rate; the range lies inside the signal's window.
 * @returns The leads with their samples and the intervals to draw dashed (TL-08).
 * @throws {TwelveLeadError} `INVALID_RANGE` when the range is empty, not finite or leaves the window.
 */
export function resampleSignal(signal: TwelveLeadSignal, range: ResampleRange): ResampledSignal {
  checkRange(signal, range);
  const leads = ECG_LEADS.map((lead) => ({
    lead,
    samples: new Float32Array(range.count),
    dashed: dashedOf(signal.leadsOff, lead, range),
  }));
  const buffers = leads.map((lead) => lead.samples);
  signal.segments.forEach((segment) => {
    drawSegment(signal, segment, range, buffers);
  });
  return { t0Ms: range.t0Ms, count: range.count, sampleRateHz: range.sampleRateHz, leads };
}

/**
 * Draws a record: its window in twelve leads at {@link RECORD_SAMPLE_RATE_HZ}, 5 000 samples each.
 *
 * @param record - The record.
 * @returns The re-sampled window.
 * @throws {TwelveLeadError} `INVALID_RANGE` when the record's signal does not cover its window.
 */
export function resampleRecord(record: TwelveLeadRecord): ResampledSignal {
  return resampleSignal(record.signal, {
    t0Ms: record.windowStartMs,
    count: (record.windowMs * RECORD_SAMPLE_RATE_HZ) / MS_PER_SECOND,
    sampleRateHz: RECORD_SAMPLE_RATE_HZ,
  });
}
