import { canStartPacing } from "./pacer-conditions.js";
import { MAX_OUTPUT_MA, MAX_RATE_PPM, MIN_RATE_PPM } from "./pacer-model.js";
import { withOverlay } from "./pacer-overlay.js";
import { deliverDue } from "./pacer-pulses.js";
import { reportOf } from "./pacer-report.js";
import { senseComplex } from "./pacer-sensing.js";

import type { PacerConditions, PacerMode, PacerState } from "./pacer-model.js";
import type { PacerInput } from "./pacer-pulses.js";
import type { PacerReport } from "./pacer-report.js";
import type { SensedComplex } from "./pacer-sensing.js";
import type { PacerStopCause } from "./pacer-stop.js";

/** `pacingChanged` is sent with these values at this clock time (D3-PAC-053, D3-PAC-054). */
export interface PacerReportEffect {
  readonly kind: "report";
  readonly report: PacerReport;
  readonly atMs: number;
}

/** What a step asks the machine to do besides storing the state; only the report of `pacingChanged` for now. */
export type PacerEffect = PacerReportEffect;

/** The state after a step and the effects of the step, in order. */
export interface PacerStep {
  readonly state: PacerState;
  readonly effects: readonly PacerEffect[];
}

/** A step that changes nothing. */
export function unchangedPacer(state: PacerState): PacerStep {
  return { state, effects: [] };
}

/** A step with the report of the new state. */
function reported(state: PacerState, nowMs: number): PacerStep {
  return { state, effects: [{ kind: "report", report: reportOf(state), atMs: nowMs }] };
}

/**
 * Brings the pacer up to date with the clock before a command or at a wake-up: the pulses that are
 * due at or before the time are delivered, each at its due time (D3-PAC-031, D3-PAC-032).
 *
 * @param state - The pacer state.
 * @param input - The clock time and the capture flag.
 * @returns The state.
 */
export function settlePacer(state: PacerState, input: PacerInput): PacerState {
  return deliverDue(state, input, "due");
}

/**
 * Delivers what a command made due at once: a pulse whose due time a start or a change of the
 * rate, the mode or `4:1` brought into the past is delivered at the clock time (D3-PAC-032).
 *
 * @param step - The step of the command.
 * @param input - The clock time and the capture flag.
 * @returns The step with the pulses.
 */
export function deliverNow(step: PacerStep, input: PacerInput): PacerStep {
  return { ...step, state: deliverDue(step.state, input, "now") };
}

/**
 * `Stop Pacing`, an interruption or the exit from Pacer mode: pacing stops at once, a `4:1` hold
 * ends, the stop is remembered for the pacer alarm facts and `pacingChanged { on: false }` is sent
 * once (D3-PAC-007, D3-PAC-030, D3-PAC-034, D3-PAC-045, D3-PAC-047, D3-PAC-048, D3-PAC-053).
 *
 * @param state - The pacer state.
 * @param cause - Why pacing stops.
 * @param nowMs - The clock time.
 * @returns The step; nothing while stopped.
 */
export function stopPacing(state: PacerState, cause: PacerStopCause, nowMs: number): PacerStep {
  if (!state.running) {
    return unchangedPacer(state);
  }
  return reported(
    withOverlay({
      ...state,
      running: false,
      held: false,
      startedAtMs: undefined,
      lastStop: { cause, atMs: nowMs },
    }),
    nowMs,
  );
}

/**
 * `Start Pacing` (PA04, D3-PAC-028, D3-PAC-029): pacing starts at once with the shown values, also
 * with 0 mA and also with `4:1` still held; the first pulse follows the rules of the mode. A stop of
 * an earlier run ends its alarm facts. Without the start conditions nothing happens.
 *
 * @param state - The pacer state.
 * @param input - The clock time and the capture flag.
 * @returns The step.
 */
export function startPacing(state: PacerState, input: PacerInput): PacerStep {
  if (!canStartPacing(state)) {
    return unchangedPacer(state);
  }
  const started: PacerState = {
    ...state,
    running: true,
    held: false,
    startedAtMs: input.nowMs,
    lastPulseAtMs: undefined,
    lastStop: undefined,
  };
  return deliverNow(reported(started, input.nowMs), input);
}

/** A change of a value while pacing: the next pulse follows it and `pacingChanged` is sent (D3-PAC-025, D3-PAC-053). */
function changed(next: PacerState, input: PacerInput): PacerStep {
  const state = withOverlay(next);
  return next.running ? deliverNow(reported(state, input.nowMs), input) : { state, effects: [] };
}

/**
 * A new rate (PA14, PA15, D3-PAC-020, D3-PAC-021): applied at once, stopped or pacing; while pacing
 * the next pulse follows it. A value outside 30..210 ppm or the same value changes nothing.
 *
 * @param state - The pacer state.
 * @param rate - The new rate in ppm.
 * @param input - The clock time and the capture flag.
 * @returns The step.
 */
export function setRate(state: PacerState, rate: number, input: PacerInput): PacerStep {
  if (rate === state.rate || rate < MIN_RATE_PPM || rate > MAX_RATE_PPM) {
    return unchangedPacer(state);
  }
  return changed({ ...state, rate }, input);
}

/**
 * A new output (PA14, PA15, D3-PAC-020, D3-PAC-022): applied at once, stopped or pacing. A value
 * outside 0..200 mA or the same value changes nothing.
 *
 * @param state - The pacer state.
 * @param output - The new output in mA.
 * @param input - The clock time and the capture flag.
 * @returns The step.
 */
export function setOutput(state: PacerState, output: number, input: PacerInput): PacerStep {
  if (output === state.output || output < 0 || output > MAX_OUTPUT_MA) {
    return unchangedPacer(state);
  }
  return changed({ ...state, output }, input);
}

/**
 * A confirmed pacer mode (PA12, PA13, PA16, PA17, D3-PAC-023, D3-PAC-025, D3-PAC-045): applied at
 * once. `Demand Mode` confirmed while pacing without a valid cable ECG stops pacing (no fall back to
 * `Fixed Mode`); the same mode changes nothing.
 *
 * @param state - The pacer state.
 * @param mode - The confirmed mode.
 * @param input - The clock time and the capture flag.
 * @returns The step.
 */
export function confirmMode(state: PacerState, mode: PacerMode, input: PacerInput): PacerStep {
  if (mode === state.mode) {
    return unchangedPacer(state);
  }
  const next: PacerState = { ...state, mode };
  if (next.running && mode === "demand" && !next.conditions.ecgValid) {
    return stopPacing(next, "ecg", input.nowMs);
  }
  return changed(next, input);
}

/**
 * `4:1` pressed (PA06, D3-PAC-033): while pacing the escape interval is four times as long and
 * `pacingChanged` carries `paused: true`; while stopped nothing happens (PA18, D3-PAC-034).
 *
 * @param state - The pacer state.
 * @param input - The clock time and the capture flag.
 * @returns The step.
 */
export function pressFourToOne(state: PacerState, input: PacerInput): PacerStep {
  if (!state.running || state.held) {
    return unchangedPacer(state);
  }
  return changed({ ...state, held: true }, input);
}

/**
 * `4:1` released (PA07, D3-PAC-033): the set rate returns at once. A release without a hold (the hold
 * ended when pacing stopped, or the key was pressed before the start) changes nothing (D3-PAC-034).
 *
 * @param state - The pacer state.
 * @param input - The clock time and the capture flag.
 * @returns The step.
 */
export function releaseFourToOne(state: PacerState, input: PacerInput): PacerStep {
  if (!state.held) {
    return unchangedPacer(state);
  }
  return changed({ ...state, held: false }, input);
}

/** The cause that interrupts running pacing under the conditions, or `undefined` while it can go on (D3-PAC-045 to D3-PAC-048). */
function interruptionOf(state: PacerState): PacerStopCause | undefined {
  const { conditions } = state;
  if (!conditions.cable) {
    return "padsCable";
  }
  if (!conditions.pads) {
    return "pads";
  }
  return state.mode === "demand" && !conditions.ecgValid ? "ecg" : undefined;
}

/**
 * The conditions changed (PA02, PA03, PA08 to PA11, PA20): the state keeps them; running pacing is
 * interrupted when the pads cable is unplugged, the pads come off the patient, or in `Demand Mode`
 * the valid cable ECG is lost; `Fixed Mode` goes on without the cable ECG (D3-PAC-046). Pacing never
 * resumes by itself (D3-PAC-051).
 *
 * @param state - The pacer state.
 * @param conditions - The conditions now.
 * @param nowMs - The clock time.
 * @returns The step.
 */
export function conditionsChanged(
  state: PacerState,
  conditions: PacerConditions,
  nowMs: number,
): PacerStep {
  const next: PacerState = { ...state, conditions };
  const cause = next.running ? interruptionOf(next) : undefined;
  if (cause !== undefined) {
    return stopPacing(next, cause, nowMs);
  }
  return { state: next, effects: [] };
}

/**
 * A QRS complex of the server rhythm (D3-PAC-032, D3-PAC-035, D3-PAC-040): see `senseComplex`.
 *
 * @param state - The pacer state.
 * @param complex - The complex.
 * @returns The step.
 */
export function complexSensed(state: PacerState, complex: SensedComplex): PacerStep {
  return { state: senseComplex(state, complex), effects: [] };
}
