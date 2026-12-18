import { endOfGrid, timeOfSample } from "./sample-grid.js";

import type { PacingOverlay } from "./ecg-overlays.js";
import type { SampleGrid } from "./sample-grid.js";

/** Height of the pace marker in millivolts (a positive marker, L15-PAC-013). */
export const PACE_SPIKE_MV = 2;

/** Width of the pace marker in milliseconds (the pulse width of the pacer, L15-PAC-004). */
export const PACE_PULSE_WIDTH_MS = 20;

/** Delay between the end of the pace pulse and the start of the paced QRS in milliseconds. */
export const PACED_QRS_DELAY_MS = 20;

/** QRS duration of a paced complex in milliseconds (wide, 120 ms or more; the catalogue's paced rhythm uses 160). */
export const PACED_QRS_MS = 160;

/** Refractory period used when the overlay gives none, in milliseconds (L15-PAC-004: 180 to 270 depending on the rate). */
export const DEFAULT_REFRACTORY_MS = 250;

/** Beat interval used for the repolarisation of a paced complex without an earlier pulse, in milliseconds. */
export const DEFAULT_PACED_INTERVAL_MS = 1000;

/** A period of session time: `fromMs <= t < toMs`. */
export interface TimeWindow {
  readonly fromMs: number;
  readonly toMs: number;
}

/** A paced complex that follows a capturing pulse. */
export interface CapturedComplex {
  /** Session time of the QRS onset in milliseconds. */
  readonly atMs: number;
  /** Time since the previous pulse in milliseconds. */
  readonly intervalMs: number;
}

/** What a pacing overlay does to an ECG. */
export interface PacingPlan {
  /** Pulse times in ascending order. */
  readonly pulseTimesMs: readonly number[];
  /** Paced complexes of the capturing pulses; empty when the current is below the threshold. */
  readonly complexes: readonly CapturedComplex[];
  /**
   * Periods in which intrinsic beats do not conduct to the ventricles: from each
   * capturing pulse for the refractory period. A beat is drawn whole or without
   * its ventricular part by the time of its QRS onset, never cut.
   */
  readonly suppressed: readonly TimeWindow[];
  /** Pulses that draw a spike but do not capture: the current is too low, or the heart is refractory. */
  readonly missedPulseTimesMs: readonly number[];
}

/** Delay between a pace pulse and the QRS onset of the paced complex it captures, in milliseconds. */
export const PACED_QRS_ONSET_MS = PACE_PULSE_WIDTH_MS + PACED_QRS_DELAY_MS;

/**
 * Whether the pulses of an overlay without a per-pulse capture list capture the heart: the
 * current reaches the threshold.
 *
 * @param overlay - The pacing overlay.
 * @returns `true` when the current is above 0 and at least the threshold.
 */
export function capturesHeart(overlay: PacingOverlay): boolean {
  return overlay.currentMa > 0 && overlay.currentMa >= overlay.captureThresholdMa;
}

/** Whether no pulse of the overlay can capture: no per-pulse list, and the current is below the threshold. */
function capturesNothing(overlay: PacingOverlay): boolean {
  return overlay.capturedPulseTimesMs === undefined && !capturesHeart(overlay);
}

/**
 * Tells whether the pulse at a time is meant to capture the heart (before the refractory
 * period is looked at): the per-pulse list when the overlay has one, else the current against
 * the threshold.
 *
 * @param overlay - The pacing overlay.
 * @returns A function from the time of a pulse to the answer.
 */
function captureRuleOf(overlay: PacingOverlay): (pulseMs: number) => boolean {
  const captured = overlay.capturedPulseTimesMs;
  if (captured === undefined) {
    const everyPulse = capturesHeart(overlay);
    return () => everyPulse;
  }
  const times = new Set(captured);
  return (pulseMs) => times.has(pulseMs);
}

/** One thing that happens in the order of time: an intrinsic QRS onset or a pace pulse. */
interface TimedEvent {
  readonly atMs: number;
  readonly pulse: boolean;
  /** Time of the pulse before this pulse; `undefined` for an intrinsic onset and for a first pulse. */
  readonly pulseBeforeMs?: number;
}

/** Which of the (sorted) pulses to work out: indices from `firstIndex` up to, not including, `endIndex`. */
export interface PulseRange {
  readonly firstIndex: number;
  readonly endIndex: number;
}

function byTime(first: TimedEvent, second: TimedEvent): number {
  if (first.atMs !== second.atMs) {
    return first.atMs - second.atMs;
  }
  // An intrinsic QRS that starts with a pulse counts first: the pulse then finds the heart refractory.
  return Number(first.pulse) - Number(second.pulse);
}

function timelineOf(
  sortedPulsesMs: readonly number[],
  range: PulseRange,
  intrinsicOnsetsMs: readonly number[],
): readonly TimedEvent[] {
  const pulses: readonly TimedEvent[] = sortedPulsesMs
    .slice(range.firstIndex, range.endIndex)
    .map((atMs, offset) => {
      const before = sortedPulsesMs.at(range.firstIndex + offset - 1);
      return {
        atMs,
        pulse: true,
        ...(range.firstIndex + offset === 0 || before === undefined
          ? {}
          : { pulseBeforeMs: before }),
      };
    });
  const onsets: readonly TimedEvent[] = intrinsicOnsetsMs.map((atMs) => ({ atMs, pulse: false }));
  return [...onsets, ...pulses].sort(byTime);
}

/**
 * Works out the effect of the pacing overlay in the order of time. A pulse
 * captures when it is meant to (the current reaches the threshold, or its time is in
 * `capturedPulseTimesMs` when the overlay has that list) and the ventricles are not
 * refractory: no intrinsic QRS onset and no earlier paced QRS onset lies
 * within the refractory period before it. Otherwise it draws only its spike
 * (functional non-capture). An intrinsic QRS whose onset lies in the
 * refractory period after a capturing pulse is suppressed (only its P wave is
 * drawn); the decision is made by the QRS onset, so a beat is never cut.
 *
 * @param overlay - The pacing overlay.
 * @param intrinsicOnsetsMs - QRS onsets of the intrinsic rhythm in milliseconds, any order. They
 *   must cover the refractory period before the first pulse to plan and reach up to the last one.
 * @param range - The pulses to plan (all by default). The first of them must not depend on an
 *   earlier pulse: no pulse lies within twice the refractory period (plus the delay of the paced
 *   QRS) before it.
 * @returns The plan.
 */
export function planPacing(
  overlay: PacingOverlay,
  intrinsicOnsetsMs: readonly number[],
  range?: PulseRange,
): PacingPlan {
  const pulseTimesMs = [...overlay.pulseTimesMs].sort((first, second) => first - second);
  const meantToCapture = captureRuleOf(overlay);
  if (capturesNothing(overlay)) {
    return { pulseTimesMs, complexes: [], suppressed: [], missedPulseTimesMs: pulseTimesMs };
  }
  const refractoryMs = overlay.refractoryMs ?? DEFAULT_REFRACTORY_MS;
  const timeline = timelineOf(
    pulseTimesMs,
    range ?? { firstIndex: 0, endIndex: pulseTimesMs.length },
    intrinsicOnsetsMs,
  );
  const complexes: CapturedComplex[] = [];
  const suppressed: TimeWindow[] = [];
  const missed: number[] = [];
  let lastDepolarisationMs = Number.NEGATIVE_INFINITY;
  let lastCaptureMs = Number.NEGATIVE_INFINITY;
  for (const event of timeline) {
    if (!event.pulse) {
      // A QRS in the refractory period after a capturing pulse is suppressed, so it depolarises nothing.
      lastDepolarisationMs =
        event.atMs - lastCaptureMs >= refractoryMs ? event.atMs : lastDepolarisationMs;
    } else if (meantToCapture(event.atMs) && event.atMs - lastDepolarisationMs >= refractoryMs) {
      const intervalMs = event.atMs - (event.pulseBeforeMs ?? Number.NEGATIVE_INFINITY);
      complexes.push({ atMs: event.atMs + PACED_QRS_ONSET_MS, intervalMs });
      suppressed.push({ fromMs: event.atMs, toMs: event.atMs + refractoryMs });
      lastCaptureMs = event.atMs;
      lastDepolarisationMs = event.atMs + PACED_QRS_ONSET_MS;
    } else {
      missed.push(event.atMs);
    }
  }
  return { pulseTimesMs, complexes, suppressed, missedPulseTimesMs: missed };
}

/**
 * Whether the ventricular part of a beat at a time is suppressed by pacing.
 *
 * @param suppressed - The suppression periods of the pacing plan.
 * @param atMs - Session time of the beat in milliseconds.
 * @returns `true` when the time lies in one of the periods.
 */
export function isSuppressed(suppressed: readonly TimeWindow[], atMs: number): boolean {
  return suppressed.some((window) => atMs >= window.fromMs && atMs < window.toMs);
}

/**
 * Beat interval for the repolarisation of a paced complex.
 *
 * @param complex - The complex.
 * @returns The time since the previous pulse, or a default when there is none or it is too long ago.
 */
export function pacedIntervalMs(complex: CapturedComplex): number {
  return Number.isFinite(complex.intervalMs) && complex.intervalMs > 0
    ? complex.intervalMs
    : DEFAULT_PACED_INTERVAL_MS;
}

/**
 * Adds the pace markers to the samples: a rectangle of {@link PACE_SPIKE_MV}
 * lasting {@link PACE_PULSE_WIDTH_MS} from each pulse, in every lead.
 *
 * @param signal - Samples in millivolts; changed in place.
 * @param grid - Times of the samples.
 * @param pulseTimesMs - Pulse times in milliseconds.
 */
export function addPaceSpikes(
  signal: Float64Array,
  grid: SampleGrid,
  pulseTimesMs: readonly number[],
): void {
  const near = pulseTimesMs.filter(
    (pulseMs) => pulseMs < endOfGrid(grid) && pulseMs + PACE_PULSE_WIDTH_MS > grid.startMs,
  );
  if (near.length === 0) {
    return;
  }
  signal.set(
    signal.map((value, index) => {
      const timeMs = timeOfSample(grid, index);
      const inSpike = near.some(
        (pulseMs) => timeMs >= pulseMs && timeMs < pulseMs + PACE_PULSE_WIDTH_MS,
      );
      return inSpike ? value + PACE_SPIKE_MV : value;
    }),
  );
}
