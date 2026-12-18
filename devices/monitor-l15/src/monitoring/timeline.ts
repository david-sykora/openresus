import type { TraceSegment } from "./state.js";

/**
 * The history of what channel 1 drew: lead and size changes by time. The
 * sampler of the trace reads it so that a new size applies to the newly drawn
 * part only (L15-ECG-003) and a new lead starts 0.4 s after the press
 * (L15-ECG-002).
 */

/** The trace of a new lead starts this long after the LEAD press in milliseconds (L15-ECG-002, `timer.traceStart`). */
export const TRACE_START_MS = 400;

/** Segments that ended longer ago than this are dropped, in milliseconds. */
export const TIMELINE_KEEP_MS = 30_000;

/**
 * Adds a segment that applies from a time on.
 *
 * @param timeline - The segments so far, oldest first.
 * @param segment - The new segment.
 * @param nowMs - The time now; segments that ended before `nowMs` minus the keep time are dropped.
 * @returns The new timeline. A segment that starts before the last one replaces the part of it that it covers.
 */
export function appendSegment(
  timeline: readonly TraceSegment[],
  segment: TraceSegment,
  nowMs: number,
): readonly TraceSegment[] {
  const kept = timeline.filter((entry) => entry.fromMs < segment.fromMs);
  const all = [...kept, segment];
  const cutoff = nowMs - TIMELINE_KEEP_MS;
  const firstNeeded = all.findLastIndex((entry) => entry.fromMs <= cutoff);
  return firstNeeded > 0 ? all.slice(firstNeeded) : all;
}

/**
 * The segment that applies at a time.
 *
 * @param timeline - The segments, oldest first; not empty.
 * @param atMs - A session time in milliseconds.
 * @returns The last segment that starts at or before `atMs`; the first one for an earlier time.
 */
export function segmentAt(
  timeline: readonly TraceSegment[],
  atMs: number,
): TraceSegment | undefined {
  const index = timeline.findLastIndex((entry) => entry.fromMs <= atMs);
  return timeline.at(Math.max(0, index));
}
