import { WaveformError } from "../waveform-error.js";
import { MAX_WINDOW_MS, MIN_BEAT_INTERVAL_MS } from "./beat-event.js";

import type { BeatEvent, BeatSchedule } from "./beat-event.js";

/** Margin that covers the rounding of event times to whole milliseconds. */
const ROUNDING_MARGIN_MS = 1;

/** Number of repeats of the pattern whose spacing is verified when a schedule is created. */
const CHECKED_PATTERNS = 3;

/**
 * A sequence of events anchored on a regular grid `startMs + index * periodMs`:
 * the event with a given index is a pure function of that index.
 */
export interface EventStream {
  /** Session time of the grid origin in milliseconds. */
  readonly startMs: number;
  /** Distance of the grid points in milliseconds (positive). */
  readonly periodMs: number;
  /** Lowest distance of an event time from its grid point, in milliseconds. */
  readonly minOffsetMs: number;
  /** Highest distance of an event time from its grid point, in milliseconds. */
  readonly maxOffsetMs: number;
  /** Number of grid points after which the pattern of the stream repeats (1 for a regular stream). */
  readonly patternLength: number;
  /**
   * The event of a grid point.
   *
   * @param index - Grid index, a non-negative integer.
   */
  eventAt(index: number): BeatEvent;
}

/** Time of the earliest part of an event: its P wave or its QRS. */
function earliestTime(event: BeatEvent): number {
  return Math.min(event.at, event.pWaveAt ?? event.at);
}

function eventsOfStream(stream: EventStream, t0: number, t1: number): readonly BeatEvent[] {
  const first = Math.max(
    0,
    Math.floor((t0 - stream.startMs - stream.maxOffsetMs - ROUNDING_MARGIN_MS) / stream.periodMs),
  );
  const end = Math.ceil(
    (t1 - stream.startMs - stream.minOffsetMs + ROUNDING_MARGIN_MS) / stream.periodMs,
  );
  const events: BeatEvent[] = [];
  for (let index = first; index < end; index += 1) {
    const event = stream.eventAt(index);
    if (event.at >= t0 && event.at < t1 && earliestTime(event) >= stream.startMs) {
      events.push(event);
    }
  }
  return events;
}

function checkWindow(t0: number, t1: number): void {
  if (!Number.isFinite(t0) || !Number.isFinite(t1)) {
    throw new WaveformError("INVALID_WINDOW", "The window bounds must be finite numbers");
  }
  if (t1 < t0) {
    throw new WaveformError(
      "INVALID_WINDOW",
      `The window must not end before it starts, got ${String(t0)} to ${String(t1)}`,
    );
  }
  if (t1 - t0 > MAX_WINDOW_MS) {
    throw new WaveformError(
      "INVALID_WINDOW",
      `The window must not be longer than ${String(MAX_WINDOW_MS)} ms, got ${String(t1 - t0)} ms`,
    );
  }
}

/**
 * Verifies that the QRS complexes of the first repeats of the streams are at
 * least the refractory minimum apart.
 *
 * @param streams - Streams of one rhythm.
 * @throws {WaveformError} `INVALID_TIMING` when two QRS complexes are too close.
 */
export function assertMinimumQrsSpacing(streams: readonly EventStream[]): void {
  const times = streams
    .flatMap((stream) =>
      Array.from({ length: CHECKED_PATTERNS * stream.patternLength + 1 }, (_, index) =>
        stream.eventAt(index),
      ),
    )
    .filter((event) => event.qrsMs > 0)
    .map((event) => event.at)
    .sort((first, second) => first - second);
  times.reduce<number | undefined>((previous, time) => {
    if (previous !== undefined && time - previous < MIN_BEAT_INTERVAL_MS) {
      throw new WaveformError(
        "INVALID_TIMING",
        `Two QRS complexes ${String(time - previous)} ms apart are closer than the minimum of ${String(MIN_BEAT_INTERVAL_MS)} ms`,
      );
    }
    return time;
  }, undefined);
}

/**
 * Builds the schedule of a rhythm from its streams.
 *
 * @param streams - Event streams of the rhythm (none for a rhythm without beats).
 * @returns The schedule: the events of all streams in order of time.
 */
export function createScheduleFromStreams(streams: readonly EventStream[]): BeatSchedule {
  return {
    beatsBetween(t0: number, t1: number): readonly BeatEvent[] {
      checkWindow(t0, t1);
      return streams
        .flatMap((stream) => eventsOfStream(stream, t0, t1))
        .sort((first, second) => first.at - second.at);
    },
  };
}
