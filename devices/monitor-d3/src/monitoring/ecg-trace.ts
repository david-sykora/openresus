import type { EcgLead } from "@openresus/waveforms";

/** What an ECG row draws from a time on: the lead of the waveform engine, or the dashed line (`undefined`) (D3-ECG-027). */
export interface TraceEntry {
  /** The session time from which the entry holds. */
  readonly atMs: number;
  /** The lead drawn, or `undefined` while the row has no valid signal. */
  readonly lead: EcgLead | undefined;
}

/** The history of one ECG row, oldest first; the sampler and the dashed line read it. */
export type Trace = readonly TraceEntry[];

/** The history is kept this long: a little more than the longest sweep (513 px at 6.25 mm/s are 15.6 s). */
export const TRACE_KEPT_MS = 30_000;

/**
 * What the row draws at a time (D3-ECG-027): the entry in force at that time, the first entry for a
 * time before the history begins.
 *
 * @param trace - The history of the row.
 * @param atMs - The session time.
 * @returns The lead, or `undefined` for the dashed line (also for an empty history).
 */
export function leadAt(trace: Trace, atMs: number): EcgLead | undefined {
  const inForce = trace.findLast((entry) => entry.atMs <= atMs) ?? trace.at(0);
  return inForce?.lead;
}

/**
 * Appends what the row draws from now on: nothing is added while it is the same as before, so a new
 * lead continues from the sweep position and a valid signal resumes there (D3-ECG-027). Entries
 * older than the longest sweep are dropped except the one still in force at the cut.
 *
 * @param trace - The history of the row.
 * @param lead - The lead drawn from now on, or `undefined` for the dashed line.
 * @param nowMs - The session time.
 * @returns The new history; the same one when nothing changes.
 */
export function withTrace(trace: Trace, lead: EcgLead | undefined, nowMs: number): Trace {
  const last = trace.at(-1);
  if (last !== undefined && last.lead === lead) {
    return trace;
  }
  const cut = nowMs - TRACE_KEPT_MS;
  const firstKept = Math.max(
    0,
    trace.findLastIndex((entry) => entry.atMs <= cut),
  );
  return [...trace.slice(firstKept), { atMs: nowMs, lead }];
}

/**
 * The spans of a history in which the row has no valid signal, clipped to a window.
 *
 * @param trace - The history of the row.
 * @param fromMs - The start of the window.
 * @param toMs - The end of the window.
 * @returns The spans `[from, to)` in order; an empty history is invalid for the whole window.
 */
export function invalidSpansIn(
  trace: Trace,
  fromMs: number,
  toMs: number,
): readonly (readonly [number, number])[] {
  if (trace.length === 0) {
    return [[fromMs, toMs]];
  }
  const spans: (readonly [number, number])[] = [];
  trace.forEach((entry, index) => {
    const start = index === 0 ? Number.NEGATIVE_INFINITY : entry.atMs;
    const end = trace.at(index + 1)?.atMs ?? Number.POSITIVE_INFINITY;
    const from = Math.max(start, fromMs);
    const to = Math.min(end, toMs);
    if (entry.lead === undefined && from < to) {
      spans.push([from, to]);
    }
  });
  return spans;
}
