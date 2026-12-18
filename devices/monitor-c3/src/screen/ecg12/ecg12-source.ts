import {
  TWELVE_LEAD_WINDOW_MS,
  TwelveLeadError,
  qrsOnsetsOf,
  resampleSignal,
} from "@openresus/device-sdk/twelve-lead";
import type {
  DashedInterval,
  SignalHistory,
  TwelveLeadSignal,
} from "@openresus/device-sdk/twelve-lead";
import { ECG_LEADS } from "@openresus/waveforms";

import { ECG_RATE_HZ } from "../curve-samplers.js";

import type { Accessor } from "solid-js";

const MS_PER_SECOND = 1000;

/** The time between two samples of a cell, in ms: the cells are drawn at the ECG rate (C3-L12-012). */
export const ECG12_STEP_MS = MS_PER_SECOND / ECG_RATE_HZ;

/** The most samples one re-sample holds: a signal frozen from the history is 10 s long (TL-01). */
const MAX_CHUNK = (TWELVE_LEAD_WINDOW_MS * ECG_RATE_HZ) / MS_PER_SECOND;

/** Rounding slack for a time that lies on the sample grid, in samples. */
const GRID_SLACK = 1e-9;

/** How many re-sampled ranges the source keeps: the frames of the twelve cells ask for ranges that differ by a sample at most. */
const CACHE_SIZE = 4;

/** What the preview reads: the signal history of the device and the time from which it covers the signal. */
export interface PreviewHistory {
  readonly history: Accessor<SignalHistory>;
  /** The session time from which the history covers the signal, or `undefined` while it covers nothing. */
  readonly coveredFromMs: Accessor<number | undefined>;
}

/** The twelve leads of a range of the grid, re-sampled once for the twelve cells. */
export interface PreviewRange {
  /** The grid index of the first sample: its time is `firstIndex x ECG12_STEP_MS`. */
  readonly firstIndex: number;
  readonly count: number;
  /** The first samples that lie before the start of the history: they hold 0 and have no signal (OQ-847). */
  readonly uncovered: number;
  /** The samples of each lead in the order of `ECG_LEADS`, `count` values each. */
  readonly samples: readonly Float32Array[];
  /** The periods in which each lead is unusable (electrodes off, no cable), in the order of `ECG_LEADS`. */
  readonly dashed: readonly (readonly DashedInterval[])[];
}

/** What the overlay of a preview needs of the history in a period of time. */
export interface PreviewMarks {
  /** The times of the centres of the QRS complexes of the period (C3-L12-013). */
  readonly centres: readonly number[];
  /** For each lead in the order of `ECG_LEADS`: the periods without signal, before the history or with the lead off (C3-L12-019, OQ-847). */
  readonly noSignal: readonly (readonly DashedInterval[])[];
}

/** Reads the history for the preview. */
export interface PreviewSource {
  /**
   * The twelve leads of `count` samples from the grid index `firstIndex`, re-sampled with the
   * re-sampler of the history at the cell rate (C3-L12-012, C3-L12-018); a range already read by another
   * cell is not read again.
   */
  readonly read: (firstIndex: number, count: number) => PreviewRange;
  /** The QRS centres and the periods without signal between two times (C3-L12-013, C3-L12-019). */
  readonly marks: (fromMs: number, toMs: number) => PreviewMarks;
}

/** The first grid index that lies at or after a time. */
function indexAtOrAfter(timeMs: number): number {
  return Math.ceil(timeMs / ECG12_STEP_MS - GRID_SLACK);
}

/** The first grid index the history covers; `Infinity` while it covers nothing. */
function firstCoveredIndex(coveredFromMs: number | undefined): number {
  return coveredFromMs === undefined ? Number.POSITIVE_INFINITY : indexAtOrAfter(coveredFromMs);
}

/** Whether a frozen part cannot be made because the history does not cover its start (the only error that is handled). */
function isNotCovered(error: unknown): boolean {
  return error instanceof TwelveLeadError && error.code === "WINDOW_NOT_COVERED";
}

/** The part of a list of intervals that lies in a period, as the re-sampler clips it. */
function clipped(
  intervals: readonly DashedInterval[],
  fromMs: number,
  toMs: number,
): readonly DashedInterval[] {
  return intervals
    .map((interval) => ({
      fromMs: Math.max(interval.fromMs, fromMs),
      toMs: Math.min(interval.toMs, toMs),
    }))
    .filter((interval) => interval.fromMs < interval.toMs);
}

/** The signal of the history from a time on, or `undefined` when the history does not cover the time. */
function frozenFrom(history: SignalHistory, fromMs: number): TwelveLeadSignal | undefined {
  try {
    return history.freeze(fromMs);
  } catch (error) {
    // The history starts later than the time: that part of the grid has no signal (OQ-847). Every other error is a defect and goes on.
    if (isNotCovered(error)) {
      return undefined;
    }
    throw error;
  }
}

/** Re-samples one chunk of at most 10 s that the history covers into the buffers of the range; its dashed periods, or `undefined` when the history does not cover it. */
function fillChunk(
  history: SignalHistory,
  first: number,
  count: number,
  into: readonly Float32Array[],
  offset: number,
): readonly (readonly DashedInterval[])[] | undefined {
  const startMs = first * ECG12_STEP_MS;
  const signal = frozenFrom(history, startMs);
  if (signal === undefined) {
    return undefined;
  }
  const drawn = resampleSignal(signal, { t0Ms: startMs, count, sampleRateHz: ECG_RATE_HZ });
  drawn.leads.forEach((lead, index) => {
    into.at(index)?.set(lead.samples, offset);
  });
  return drawn.leads.map((lead) => lead.dashed);
}

function emptyRange(firstIndex: number, count: number, uncovered: number): PreviewRange {
  return {
    firstIndex,
    count,
    uncovered,
    samples: ECG_LEADS.map(() => new Float32Array(count)),
    dashed: ECG_LEADS.map(() => []),
  };
}

/** Reads a range from the history: the covered part chunk by chunk, the part before the history as no signal. */
function readRange(inputs: PreviewHistory, firstIndex: number, count: number): PreviewRange {
  const uncovered = Math.min(
    Math.max(firstCoveredIndex(inputs.coveredFromMs()) - firstIndex, 0),
    count,
  );
  const empty = emptyRange(firstIndex, count, uncovered);
  const history = inputs.history();
  let dashed: readonly (readonly DashedInterval[])[] = empty.dashed;
  for (let offset = uncovered; offset < count; offset += MAX_CHUNK) {
    const size = Math.min(MAX_CHUNK, count - offset);
    const chunk = fillChunk(history, firstIndex + offset, size, empty.samples, offset);
    if (chunk === undefined) {
      return emptyRange(firstIndex, count, count);
    }
    dashed = dashed.map((intervals, lead) => [...intervals, ...(chunk.at(lead) ?? [])]);
  }
  return { ...empty, dashed };
}

/** Whether a cached range holds a request. */
function holds(range: PreviewRange, firstIndex: number, count: number): boolean {
  return range.firstIndex <= firstIndex && range.firstIndex + range.count >= firstIndex + count;
}

/**
 * The source of the preview (ADR 0018: one history and one re-sampler): every cell asks it for its
 * lead, and the twelve leads of a range are re-sampled once and kept for the cells that ask for
 * the same range in the same frame.
 *
 * @param inputs - The signal history of the device and where it starts.
 * @returns The source.
 */
export function createPreviewSource(inputs: PreviewHistory): PreviewSource {
  let cache: readonly PreviewRange[] = [];
  return {
    read: (firstIndex, count): PreviewRange => {
      const hit = cache.find((range) => holds(range, firstIndex, count));
      if (hit !== undefined) {
        return hit;
      }
      const range = readRange(inputs, firstIndex, count);
      cache = [range, ...cache].slice(0, CACHE_SIZE);
      return range;
    },
    marks: (fromMs, toMs): PreviewMarks => marksOf(inputs, fromMs, toMs),
  };
}

/** The periods of a lead with no signal between two times: the part before the history and the leads off. */
function noSignalOf(
  signal: TwelveLeadSignal | undefined,
  coveredMs: number,
  fromMs: number,
  toMs: number,
): readonly (readonly DashedInterval[])[] {
  const before: readonly DashedInterval[] =
    coveredMs > fromMs ? [{ fromMs, toMs: Math.min(coveredMs, toMs) }] : [];
  return ECG_LEADS.map((lead) => [
    ...before,
    ...clipped(
      signal?.leadsOff.filter((interval) => interval.lead === lead) ?? [],
      Math.max(fromMs, coveredMs),
      toMs,
    ),
  ]);
}

function marksOf(inputs: PreviewHistory, fromMs: number, toMs: number): PreviewMarks {
  const covered = inputs.coveredFromMs();
  const coveredMs =
    covered === undefined ? Number.POSITIVE_INFINITY : firstCoveredIndex(covered) * ECG12_STEP_MS;
  const startMs = Math.max(fromMs, coveredMs);
  const signal = startMs < toMs ? frozenFrom(inputs.history(), startMs) : undefined;
  const centres =
    signal === undefined
      ? []
      : qrsOnsetsOf(signal)
          .map((qrs) => qrs.atMs + qrs.qrsMs / 2)
          .filter((centre) => centre >= startMs && centre < toMs);
  return { centres, noSignal: noSignalOf(signal, coveredMs, fromMs, toMs) };
}
