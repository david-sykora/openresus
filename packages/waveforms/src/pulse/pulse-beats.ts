import { pulseFraction } from "./pulse-shape.js";

import type { PulseProfile } from "./pulse-shape.js";

/** Longest beat a pulse shape is stretched to in milliseconds (12 beats per minute); a longer gap is a pause. */
export const MAX_PULSE_INTERVAL_MS = 5000;

/** Length of the shape of a pulse that no beat follows and no beat precedes, in milliseconds (the last beat of a train keeps the length of the beat before it). */
export const LONE_PULSE_INTERVAL_MS = 1000;

/** Time in which a pulse that no beat follows runs off to its level without flow, in milliseconds. */
export const RUNOFF_MS = 6000;

/**
 * Time in which the first beat after a pause (a start from the
 * level without flow, as after a rhythm without output or at the first pace
 * pulse) grows to its perfused level, in milliseconds.
 */
export const RESTART_RAMP_MS = 400;

/** How far before a window beats are looked up, in milliseconds: the longest pulse, its run-off and the beat before it. */
export const PULSE_REACH_BACK_MS = LONE_PULSE_INTERVAL_MS + RUNOFF_MS + MAX_PULSE_INTERVAL_MS;

/** How far after a window beats are looked up, in milliseconds: the beat that decides the length of the last pulse. */
export const PULSE_REACH_FORWARD_MS = MAX_PULSE_INTERVAL_MS;

/** One mechanical beat: the onset of its pulse and the facts that shape it. */
export interface PulseBeat {
  /** Session time of the QRS onset that produces the pulse, in milliseconds. */
  readonly onsetMs: number;
  /** Length of the shape of the pulse in milliseconds. */
  readonly intervalMs: number;
  /** Whether a beat of the same train came less than {@link MAX_PULSE_INTERVAL_MS} before this one. */
  readonly hasPrevious: boolean;
  /** Whether a beat of the same train follows within {@link MAX_PULSE_INTERVAL_MS}. */
  readonly hasNext: boolean;
}

/** The state of the pulse train at one time. */
export interface BeatState {
  /** Whether a pulse is running (its shape or its run-off). */
  readonly active: boolean;
  /** The shape of the running pulse, 0 to 1. */
  readonly fraction: number;
  /** Length of the shape of the running pulse in milliseconds (0 when none runs). */
  readonly intervalMs: number;
  /**
   * How much of the perfused level the pulse stands on, 0 to 1: it grows over
   * {@link RESTART_RAMP_MS} after a pause and falls to 0 after the last beat of a train.
   */
  readonly level: number;
}

const NO_BEAT: BeatState = { active: false, fraction: 0, intervalMs: 0, level: 0 };

/**
 * Turns the onsets of the mechanical beats into pulses.
 *
 * @param onsetsMs - Onsets in ascending order.
 * @returns The beats.
 */
export function beatsFromOnsets(onsetsMs: readonly number[]): readonly PulseBeat[] {
  return onsetsMs.map((onsetMs, index): PulseBeat => {
    const previous = onsetsMs.at(index - 1);
    const next = onsetsMs.at(index + 1);
    const hasNext = next !== undefined && next - onsetMs <= MAX_PULSE_INTERVAL_MS;
    const gapBeforeMs = index > 0 && previous !== undefined ? onsetMs - previous : undefined;
    const hasPrevious = gapBeforeMs !== undefined && gapBeforeMs <= MAX_PULSE_INTERVAL_MS;
    const lastIntervalMs =
      gapBeforeMs !== undefined && gapBeforeMs <= MAX_PULSE_INTERVAL_MS
        ? gapBeforeMs
        : LONE_PULSE_INTERVAL_MS;
    return {
      onsetMs,
      intervalMs: hasNext ? next - onsetMs : lastIntervalMs,
      hasPrevious,
      hasNext,
    };
  });
}

function lastBeatAtOrBefore(beats: readonly PulseBeat[], timeMs: number): PulseBeat | undefined {
  let low = 0;
  let high = beats.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((beats.at(middle)?.onsetMs ?? Infinity) <= timeMs) {
      low = middle + 1;
    } else {
      high = middle;
    }
  }
  return low === 0 ? undefined : beats.at(low - 1);
}

function smoothStep(share: number): number {
  return share * share * (3 - 2 * share);
}

function levelOf(beat: PulseBeat, elapsedMs: number): number {
  if (!beat.hasNext && elapsedMs >= beat.intervalMs) {
    const share = (elapsedMs - beat.intervalMs) / RUNOFF_MS;
    return share >= 1 ? 0 : 0.5 * (1 + Math.cos(Math.PI * share));
  }
  return beat.hasPrevious
    ? 1
    : smoothStep(Math.min(1, elapsedMs / Math.min(RESTART_RAMP_MS, beat.intervalMs)));
}

/**
 * The running pulse at a time (already moved back by the delay of the profile).
 *
 * @param beats - The beats of the train in ascending order.
 * @param profile - The shape of the pulses.
 * @param pulseTimeMs - Session time minus the delay of the profile, in milliseconds.
 * @returns The state; inactive when no pulse is running.
 */
export function beatStateAt(
  beats: readonly PulseBeat[],
  profile: PulseProfile,
  pulseTimeMs: number,
): BeatState {
  const beat = lastBeatAtOrBefore(beats, pulseTimeMs);
  if (beat === undefined) {
    return NO_BEAT;
  }
  const elapsedMs = pulseTimeMs - beat.onsetMs;
  if (!beat.hasNext && elapsedMs >= beat.intervalMs + RUNOFF_MS) {
    return NO_BEAT;
  }
  return {
    active: true,
    fraction: pulseFraction(profile, elapsedMs, beat.intervalMs),
    intervalMs: beat.intervalMs,
    level: levelOf(beat, elapsedMs),
  };
}
