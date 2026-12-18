import { refractoryMsForRate } from "@openresus/waveforms";
import type { IntrinsicBeatsBetween, PacingOverlay } from "@openresus/waveforms";

import { PACING_PULSES_KEPT_MS, pacingDueMs } from "./pacing-state.js";
import { intrinsicComplexesBetween } from "./qrs-sense.js";

import type { PacerPulse, PacingState } from "./pacing-state.js";

/**
 * What a look at the pacer reads of the world: the clock time, the beats of the rhythm of the
 * latest snapshot while the ECG source in use is available (`undefined` otherwise, so no QRS is
 * sensed, OQ-2616) and `flags.pacingCaptured` of that snapshot (G1-PAC-009).
 */
export interface PacingInput {
  readonly nowMs: number;
  readonly beats: IntrinsicBeatsBetween | undefined;
  readonly captured: boolean;
}

/**
 * Which time a delivered pulse gets: the time it was due (a wake-up, so a late timer does not move
 * the rate) or the clock time (a change of the rate made a pulse due that lies in the past, which is
 * delivered at once).
 */
export type PulseStamp = "due" | "now";

/**
 * The most steps (a sensed QRS or a pulse) one look takes. Every step moves the next due time on
 * by at least an escape interval or consumes a beat, so a look needs a handful at most; the bound only
 * stops a corrupted state.
 */
const MAX_PACING_STEPS = 1024;

/** The history after a new pulse: only the pulses the sweeps can still draw (TS-70). */
function withPulse(pulses: readonly PacerPulse[], pulse: PacerPulse): readonly PacerPulse[] {
  return [...pulses, pulse].filter((entry) => pulse.atMs - entry.atMs <= PACING_PULSES_KEPT_MS);
}

/** The state after a pulse at a time: it is the new anchor of the escape interval. */
function pulseDelivered(state: PacingState, atMs: number, captured: boolean): PacingState {
  return {
    ...state,
    lastPulseAtMs: atMs,
    scannedUntilMs: Math.max(state.scannedUntilMs ?? atMs, atMs),
    pulses: withPulse(state.pulses, { atMs, captured }),
  };
}

/**
 * The R peak of the first QRS the device senses in the period from the scan position to a time
 * (OQ-2615): an intrinsic complex of the available ECG source, after the last sensed one and whose
 * onset is not inside the refractory period after the last pulse (a complex that a capturing pulse
 * suppresses lies there).
 */
function sensedPeakBefore(
  state: PacingState,
  beats: IntrinsicBeatsBetween | undefined,
  untilMs: number,
): number | undefined {
  const { scannedUntilMs, lastPulseAtMs, lastSensedAtMs } = state;
  if (beats === undefined || scannedUntilMs === undefined || untilMs <= scannedUntilMs) {
    return undefined;
  }
  const hiddenUntilMs =
    lastPulseAtMs === undefined
      ? Number.NEGATIVE_INFINITY
      : lastPulseAtMs + refractoryMsForRate(state.rateBpm);
  return intrinsicComplexesBetween(beats, scannedUntilMs, untilMs).find(
    (complex) =>
      complex.onsetMs >= hiddenUntilMs &&
      (lastSensedAtMs === undefined || complex.peakMs > lastSensedAtMs),
  )?.peakMs;
}

/**
 * Brings the pacer up to date with the clock (G1-PAC-008): looks at the QRS complexes up to the time
 * the next pulse is due, so a sensed complex moves that time on, and delivers every pulse that is due
 * at or before the clock time. With the heart rate above the set rate every escape interval is
 * restarted by a sensed complex and no pulse is delivered.
 *
 * @param state - The pacing state.
 * @param input - The clock time, the beats and the capture flag.
 * @param stamp - Which time the delivered pulses get.
 * @returns The state; the same state while pacing is off.
 */
export function settledPacing(
  state: PacingState,
  input: PacingInput,
  stamp: PulseStamp,
): PacingState {
  let current = state;
  for (let step = 0; step < MAX_PACING_STEPS; step += 1) {
    const dueMs = pacingDueMs(current);
    if (dueMs === undefined) {
      return current;
    }
    const lookUntilMs = Math.min(dueMs, input.nowMs);
    const peakMs = sensedPeakBefore(current, input.beats, lookUntilMs);
    if (peakMs !== undefined) {
      current = { ...current, lastSensedAtMs: peakMs, scannedUntilMs: peakMs };
      continue;
    }
    current = {
      ...current,
      scannedUntilMs: Math.max(current.scannedUntilMs ?? lookUntilMs, lookUntilMs),
    };
    if (dueMs > input.nowMs) {
      return current;
    }
    current = pulseDelivered(current, stamp === "now" ? input.nowMs : dueMs, input.captured);
  }
  // A corrupted state: one pulse at the clock time restarts the interval, so the next look ends.
  return pulseDelivered(current, input.nowMs, input.captured);
}

/**
 * The time until the next wake-up of the running pacer: the next pulse, at least 1 ms so a due time in
 * the past never makes a timer of zero length (the pulse is then delivered by the call that runs).
 *
 * @param state - The pacing state.
 * @param nowMs - The clock time.
 * @returns The delay in whole milliseconds.
 */
export function pacingWakeDelayMs(state: PacingState, nowMs: number): number {
  const dueMs = pacingDueMs(state) ?? nowMs;
  return Math.max(1, Math.ceil(dueMs - nowMs));
}

/**
 * The pacing overlay of the waveform engine (G1-PAC-008, G1-PAC-009, docs/architecture/waveforms.md
 * "Device-side coupling"): the pulse times the sweeps can still draw, the set current, the refractory
 * period of the set rate and, per pulse, whether the snapshot said the heart was captured when the
 * device delivered it (`capturedPulseTimesMs`), so a redraw never changes a past pulse and the device
 * never captures by itself. The engine draws the spike of each pulse. `captureThresholdMa` is 0: with
 * `capturedPulseTimesMs` the engine does not use it.
 *
 * @param state - The pacing state.
 * @returns The overlay; `undefined` while no pulse is in the history.
 */
export function pacingOverlayOf(state: PacingState): PacingOverlay | undefined {
  if (state.pulses.length === 0) {
    return undefined;
  }
  return {
    pulseTimesMs: state.pulses.map((pulse) => pulse.atMs),
    currentMa: state.currentMa,
    captureThresholdMa: 0,
    refractoryMs: refractoryMsForRate(state.rateBpm),
    capturedPulseTimesMs: state.pulses.filter((pulse) => pulse.captured).map((pulse) => pulse.atMs),
  };
}
