import { WaveformError, createBeatSchedule, sensedQrsBetween } from "@openresus/waveforms";
import type { IntrinsicBeatsBetween, SensedQrs } from "@openresus/waveforms";

import { pacingOverlayOf } from "./signal-overlays.js";

import type { TwelveLeadSegment, TwelveLeadSignal } from "./twelve-lead-types.js";

const MS_PER_MINUTE = 60_000;

/** The beats of a segment's rhythm that have a QRS complex; a rhythm that cannot be scheduled has none. */
function beatsOfSegment(segment: TwelveLeadSegment): IntrinsicBeatsBetween {
  try {
    const schedule = createBeatSchedule(segment.rhythm);
    return (fromMs, toMs) =>
      schedule
        .beatsBetween(fromMs, toMs)
        .filter((beat) => beat.qrsMs > 0)
        .map((beat) => ({ atMs: beat.at, qrsMs: beat.qrsMs }));
  } catch (error: unknown) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // The waveform engine reports a rhythm that cannot be scheduled where it draws; here the segment has no onsets.
    return () => [];
  }
}

/**
 * The QRS complexes the window holds, paced complexes included, in order of time: per segment
 * the sensing function of the waveform engine over the segment's rhythm and the recorded pulses
 * (the complexes the drawing of the record shows).
 *
 * @param signal - The frozen signal.
 * @returns The sensed complexes.
 */
export function qrsOnsetsOf(signal: TwelveLeadSignal): readonly SensedQrs[] {
  return signal.segments.flatMap((segment) =>
    sensedQrsBetween({
      fromMs: segment.fromMs,
      toMs: segment.toMs,
      pacing: pacingOverlayOf(signal, segment),
      beatsBetween: beatsOfSegment(segment),
    }),
  );
}

/**
 * The heart rate of a record's window (TL-07): `round(60 000 x (n - 1) / (last - first))` per
 * minute from the `n` QRS onsets in the window, paced complexes included.
 *
 * @param signal - The frozen signal of the record.
 * @returns Beats per minute, or `undefined` (shown as `---`) for fewer than two onsets.
 */
export function heartRateOf(signal: TwelveLeadSignal): number | undefined {
  const onsets = qrsOnsetsOf(signal);
  const first = onsets.at(0);
  const last = onsets.at(-1);
  if (first === undefined || last === undefined || last.atMs <= first.atMs) {
    return undefined;
  }
  return Math.round((MS_PER_MINUTE * (onsets.length - 1)) / (last.atMs - first.atMs));
}
