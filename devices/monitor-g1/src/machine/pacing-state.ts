import {
  MONITOR_G1_MAX_PACING_CURRENT_MA,
  MONITOR_G1_MAX_PACING_RATE_PPM,
  MONITOR_G1_MIN_PACING_RATE_PPM,
} from "@openresus/protocol";

import { START_STATE } from "./start-state.js";

/** The rate stepper changes the set rate by this many pulses per minute (G1-PAC-002). */
export const PACING_RATE_STEP_BPM = 10;

/** The current stepper changes the set current by this many milliamperes (G1-PAC-003). */
export const PACING_CURRENT_STEP_MA = 5;

/** The pacing mode the device reports: always demand, never fixed, paused or overdrive (G1-PAC-007). */
export const PACING_MODE = "demand";

/**
 * How long a delivered pulse stays in the history that the sweeps draw from, in milliseconds: a
 * little more than the longest ECG band of the two stages (about 4 s), so a redraw of the band
 * still finds every pulse it shows (G1-PAC-008).
 */
export const PACING_PULSES_KEPT_MS = 10_000;

const MS_PER_MINUTE = 60_000;

/** A pulse the device delivered and whether the snapshot said the heart was captured at that time (G1-PAC-009). */
export interface PacerPulse {
  /** The session time of the pulse in milliseconds, the time it was due. */
  readonly atMs: number;
  /** `flags.pacingCaptured` of the latest snapshot when the pulse was delivered. */
  readonly captured: boolean;
}

/** The state of the pacing block: the set values, whether pacing runs, and the pulses of the run. */
export interface PacingState {
  readonly on: boolean;
  /** The set rate in pulses per minute (G1-PAC-002). */
  readonly rateBpm: number;
  /** The set current in milliamperes (G1-PAC-003). */
  readonly currentMa: number;
  /** The delivered pulses the sweeps can still draw, oldest first; kept after a stop so a redraw does not lose them. */
  readonly pulses: readonly PacerPulse[];
  /** The session time at which the running pacing started; `undefined` while it is off. */
  readonly startedAtMs: number | undefined;
  /** The session time of the last pulse since the start; `undefined` before the first (OQ-2614). */
  readonly lastPulseAtMs: number | undefined;
  /** The session time of the R peak of the last QRS the device sensed since the start (OQ-2615). */
  readonly lastSensedAtMs: number | undefined;
  /** The session time up to which the R peaks have been looked at (exclusive); `undefined` while it is off. */
  readonly scannedUntilMs: number | undefined;
}

/** The pacing block at the start of the device: off at 70 /min and 60 mA (G1-PWR-004). */
export function initialPacing(): PacingState {
  return {
    on: false,
    rateBpm: START_STATE.pacingRateBpm,
    currentMa: START_STATE.pacingCurrentMa,
    pulses: [],
    startedAtMs: undefined,
    lastPulseAtMs: undefined,
    lastSensedAtMs: undefined,
    scannedUntilMs: undefined,
  };
}

/** One step of a value inside its range: a press at an end of the range changes nothing. */
function steppedWithin(
  value: number,
  step: number,
  direction: "down" | "up",
  min: number,
  max: number,
): number {
  return Math.min(max, Math.max(min, value + (direction === "up" ? step : -step)));
}

/**
 * The rate after a press of `−` or `+` (G1-PAC-002): a step of 10 /min between 30 and 180 /min; a
 * press at an end changes nothing.
 *
 * @param rateBpm - The set rate.
 * @param direction - `down` for `−`, `up` for `+`.
 * @returns The new set rate.
 */
export function steppedRate(rateBpm: number, direction: "down" | "up"): number {
  return steppedWithin(
    rateBpm,
    PACING_RATE_STEP_BPM,
    direction,
    MONITOR_G1_MIN_PACING_RATE_PPM,
    MONITOR_G1_MAX_PACING_RATE_PPM,
  );
}

/**
 * The current after a press of `−` or `+` (G1-PAC-003): a step of 5 mA between 0 and 200 mA; a
 * press at an end changes nothing.
 *
 * @param currentMa - The set current.
 * @param direction - `down` for `−`, `up` for `+`.
 * @returns The new set current.
 */
export function steppedCurrent(currentMa: number, direction: "down" | "up"): number {
  return steppedWithin(
    currentMa,
    PACING_CURRENT_STEP_MA,
    direction,
    0,
    MONITOR_G1_MAX_PACING_CURRENT_MA,
  );
}

/**
 * The escape interval of a rate: the time without a pulse or a sensed QRS after which the next
 * pulse is due, 60 / rate seconds (G1-PAC-008).
 *
 * @param rateBpm - The set rate in pulses per minute.
 * @returns The interval in milliseconds, not rounded.
 */
export function escapeIntervalMs(rateBpm: number): number {
  return MS_PER_MINUTE / rateBpm;
}

/**
 * Pacing starts (G1-PAC-005, G1-PAC-006): the run begins at the clock time, which counts as the
 * start of the first escape interval (OQ-2614).
 *
 * @param state - The state while pacing is off.
 * @param nowMs - The session time of the press.
 * @returns The running state; the pulses of an earlier run stay for the sweeps.
 */
export function pacingStarted(state: PacingState, nowMs: number): PacingState {
  return {
    ...state,
    on: true,
    startedAtMs: nowMs,
    lastPulseAtMs: undefined,
    lastSensedAtMs: undefined,
    scannedUntilMs: nowMs,
  };
}

/**
 * Pacing stops (G1-PAC-005, G1-PAC-006, G1-PAC-011): no further pulse is due; the delivered
 * pulses stay for the sweeps and the set values are kept.
 *
 * @param state - The running state.
 * @returns The state while pacing is off.
 */
export function pacingStopped(state: PacingState): PacingState {
  return {
    ...state,
    on: false,
    startedAtMs: undefined,
    lastPulseAtMs: undefined,
    lastSensedAtMs: undefined,
    scannedUntilMs: undefined,
  };
}

/**
 * A press of a stepper of the rate (G1-PAC-002).
 *
 * @param state - The state before the press.
 * @param direction - `down` for `−`, `up` for `+`.
 * @returns The state with the new set rate.
 */
export function rateStepped(state: PacingState, direction: "down" | "up"): PacingState {
  return { ...state, rateBpm: steppedRate(state.rateBpm, direction) };
}

/**
 * A press of a stepper of the current (G1-PAC-003).
 *
 * @param state - The state before the press.
 * @param direction - `down` for `−`, `up` for `+`.
 * @returns The state with the new set current.
 */
export function currentStepped(state: PacingState, direction: "down" | "up"): PacingState {
  return { ...state, currentMa: steppedCurrent(state.currentMa, direction) };
}

/**
 * When the next pulse is due (G1-PAC-008): the escape interval after the latest of the start, the
 * last pulse and the last sensed QRS, so no pulse is due while the patient's own rate is above the
 * set rate. The time may lie in the past: the pulse is then due at once.
 *
 * @param state - The pacing state.
 * @returns The session time in milliseconds, or `undefined` while pacing is off.
 */
export function pacingDueMs(state: PacingState): number | undefined {
  if (!state.on || state.startedAtMs === undefined) {
    return undefined;
  }
  const anchor = Math.max(
    state.startedAtMs,
    state.lastPulseAtMs ?? Number.NEGATIVE_INFINITY,
    state.lastSensedAtMs ?? Number.NEGATIVE_INFINITY,
  );
  return anchor + escapeIntervalMs(state.rateBpm);
}
