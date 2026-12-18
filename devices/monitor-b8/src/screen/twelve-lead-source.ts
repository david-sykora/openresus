import {
  TWELVE_LEAD_WINDOW_MS,
  TwelveLeadError,
  resampleSignal,
} from "@openresus/device-sdk/twelve-lead";
import type { DashedInterval } from "@openresus/device-sdk/twelve-lead";
import { ECG_LEADS, ECG_SAMPLE_RATE_HZ } from "@openresus/waveforms";

import { MS_PER_SECOND } from "./time-of-day.js";

import type { HistorySource } from "../twelve-lead/twelve-lead-sources.js";

/** The time between two samples of the traces: they are drawn at the rate of the waveform engine (B8-L12-010). */
export const STEP_MS = MS_PER_SECOND / ECG_SAMPLE_RATE_HZ;

/** The most samples one re-sample holds: a signal frozen from the history is 10 s long (TL-01). */
const MAX_CHUNK = (TWELVE_LEAD_WINDOW_MS * ECG_SAMPLE_RATE_HZ) / MS_PER_SECOND;

/** Rounding slack for a time that lies on the sample grid, in samples. */
const GRID_SLACK = 1e-9;

/**
 * A read that misses re-samples this many samples at least, one second, so that the frames of the
 * next second share one re-sample instead of one per frame (60 per second). The part after the
 * time of the frame assumes that the inputs now in force go on; a new snapshot makes the source
 * forget it (B8-L12-010).
 */
const READ_AHEAD_SAMPLES = ECG_SAMPLE_RATE_HZ;

/** How many re-sampled ranges the source keeps: the frames of the cells ask for ranges that differ by a sample or two. */
const CACHE_SIZE = 4;

/** The twelve leads of a range of the sample grid. */
export interface LeadRange {
  /** The grid index of the first sample: its time is `firstIndex x STEP_MS`. */
  readonly firstIndex: number;
  readonly count: number;
  /** The samples of each lead in the order of `ECG_LEADS`, in mV, `count` values each. */
  readonly samples: readonly Float32Array[];
  /** The periods of each lead without a signal: before the history and the leads that are not usable (B8-ECG-018). */
  readonly dashed: readonly (readonly DashedInterval[])[];
}

/** Reads the signal history for the traces. */
export interface LeadSource {
  /**
   * The twelve leads of `count` samples from the grid index `firstIndex`, re-sampled once with the
   * shared re-sampler (B8-L12-010); a range that another cell read in the same frame is not read
   * again.
   */
  readonly read: (firstIndex: number, count: number) => LeadRange;
}

/** The first grid index at or after a time. */
function indexAtOrAfter(timeMs: number): number {
  return Math.ceil(timeMs / STEP_MS - GRID_SLACK);
}

/** Whether a range was read that holds a request. */
function holds(range: LeadRange, firstIndex: number, count: number): boolean {
  return range.firstIndex <= firstIndex && range.firstIndex + range.count >= firstIndex + count;
}

/** The first grid index the history covers; `Infinity` while it covers nothing. */
function firstCovered(history: HistorySource): number {
  const coveredFromMs = history.coveredFromMs();
  return coveredFromMs === undefined ? Number.POSITIVE_INFINITY : indexAtOrAfter(coveredFromMs);
}

/** The period of a stretch of the grid. */
function periodOf(firstIndex: number, count: number): DashedInterval {
  return { fromMs: firstIndex * STEP_MS, toMs: (firstIndex + count) * STEP_MS };
}

/** A range with no signal: every lead at 0 and without signal for all of it. */
function emptyRange(firstIndex: number, count: number): LeadRange {
  return {
    firstIndex,
    count,
    samples: ECG_LEADS.map(() => new Float32Array(count)),
    dashed: ECG_LEADS.map(() => [periodOf(firstIndex, count)]),
  };
}

/** Re-samples one chunk of at most 10 s into the buffers; its periods without signal, or `undefined` when the history does not cover it. */
function fillChunk(
  history: HistorySource,
  first: number,
  count: number,
  into: readonly Float32Array[],
  offset: number,
): readonly (readonly DashedInterval[])[] | undefined {
  const startMs = first * STEP_MS;
  try {
    const signal = history.history.freeze(startMs);
    const drawn = resampleSignal(signal, {
      t0Ms: startMs,
      count,
      sampleRateHz: ECG_SAMPLE_RATE_HZ,
    });
    drawn.leads.forEach((lead, index) => {
      into.at(index)?.set(lead.samples, offset);
    });
    return drawn.leads.map((lead) => lead.dashed);
  } catch (error) {
    // The history starts later than the time: that part has no signal (B8-ECG-018). Every other error is a defect and goes on.
    if (error instanceof TwelveLeadError && error.code === "WINDOW_NOT_COVERED") {
      return undefined;
    }
    throw error;
  }
}

/** Reads a range from the history: the covered part chunk by chunk, the part before the history as no signal. */
function readRange(history: HistorySource, firstIndex: number, count: number): LeadRange {
  const uncovered = Math.min(Math.max(firstCovered(history) - firstIndex, 0), count);
  const samples = ECG_LEADS.map(() => new Float32Array(count));
  const dashed: DashedInterval[][] = ECG_LEADS.map(() =>
    uncovered > 0 ? [periodOf(firstIndex, uncovered)] : [],
  );
  for (let offset = uncovered; offset < count; offset += MAX_CHUNK) {
    const size = Math.min(MAX_CHUNK, count - offset);
    const chunk = fillChunk(history, firstIndex + offset, size, samples, offset);
    if (chunk === undefined) {
      return emptyRange(firstIndex, count);
    }
    chunk.forEach((periods, lead) => {
      dashed.at(lead)?.push(...periods);
    });
  }
  return { firstIndex, count, samples, dashed };
}

/**
 * The source of the live traces (ADR 0018: one history and one re-sampler): every cell asks it for
 * its lead, and the twelve leads of a range are re-sampled once, one second ahead, and kept for the cells and
 * the frames that ask for the same range (B8-L12-010).
 *
 * @param history - The signal history of the device and where it starts.
 * @returns The source.
 */
export function createLeadSource(history: HistorySource): LeadSource {
  let cache: readonly LeadRange[] = [];
  let cachedRevision = history.revision();
  return {
    read: (firstIndex, count): LeadRange => {
      if (history.revision() !== cachedRevision) {
        cache = [];
        cachedRevision = history.revision();
      }
      const hit = cache.find((range) => holds(range, firstIndex, count));
      if (hit !== undefined) {
        return hit;
      }
      const range = readRange(history, firstIndex, Math.max(count, READ_AHEAD_SAMPLES));
      cache = [range, ...cache].slice(0, CACHE_SIZE);
      return range;
    },
  };
}
