import {
  INFLATION_RATE_MMHG_PER_S,
  NO_CUFF_MS,
  PUMP_START_DELAY_MS,
  STEP_MMHG,
} from "./nibp-constants.js";
import { holdAt, rampDurationMs, rampTo } from "./nibp-cuff.js";
import { withState } from "./nibp-effects.js";
import { endCuffLoose, endPulseless, endWithFailure, endWithResult, toIdle } from "./nibp-ends.js";
import { endPressure, searchTarget, stepHoldMs } from "./nibp-target.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput, NibpRun } from "./nibp-model.js";

/**
 * The timeline of one measurement (04, "NIBP transitions" NB05 to NB10, NB15): the start, the pump,
 * the inflation, the step deflation with the systolic search, and the end. Each function handles one
 * event of the measurement at the time of that event, so that the times are exact on the injected
 * clock.
 */

/**
 * Starts a measurement (D3-NBP-020, D3-NBP-043): `Cuff 0` in this frame, the pump 1.0 s later; with
 * the cuff off the patient `Cuff 0` for 10 s. The condition of the last measurement goes
 * (D3-NBP-042).
 *
 * @param step - The step in `idle`.
 * @param input - The settings and the patient.
 * @param atMs - The session time of the start.
 * @returns The step with the measurement running.
 */
export function beginMeasurement(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const common = { condition: undefined, pending: false, cuff: holdAt(0, atMs) };
  if (!input.patient.cuffOn) {
    return withState(step, {
      ...common,
      phase: "noCuff",
      run: undefined,
      eventAt: atMs + NO_CUFF_MS,
    });
  }
  const run: NibpRun = {
    targetMmHg: input.settings.initialPressureMmHg,
    stepMmHg: 0,
    searchMmHg: undefined,
    reinflating: false,
  };
  return withState(step, {
    ...common,
    phase: "starting",
    run,
    eventAt: atMs + PUMP_START_DELAY_MS,
  });
}

/** The pump starts: the cuff inflates at 20 mmHg/s to the initial pressure (D3-NBP-021). */
function pumpStarted(step: NibpStep, run: NibpRun, atMs: number): NibpStep {
  const cuff = rampTo(0, run.targetMmHg, INFLATION_RATE_MMHG_PER_S, atMs);
  return withState(step, { phase: "inflating", cuff, eventAt: atMs + rampDurationMs(cuff) });
}

/** The first step after an inflation: 10 mmHg below the top pressure, held for two beats (D3-NBP-023). */
function firstStep(step: NibpStep, input: NibpInput, run: NibpRun, atMs: number): NibpStep {
  const stepMmHg = Math.max(run.targetMmHg - STEP_MMHG, 0);
  return withState(step, {
    phase: "deflating",
    run: { ...run, stepMmHg, reinflating: false },
    cuff: holdAt(stepMmHg, atMs),
    eventAt: atMs + stepHoldMs(input.patient.hr),
  });
}

/** The inflation reached the initial pressure: the first step, with the systolic search armed (D3-NBP-022). */
function inflated(step: NibpStep, input: NibpInput, run: NibpRun, atMs: number): NibpStep {
  const searchMmHg = searchTarget(input.patient.systolic, run.targetMmHg, input.category);
  return firstStep(step, input, { ...run, searchMmHg }, atMs);
}

/**
 * The end of the step deflation (NB10, NB11, D3-NBP-024 to D3-NBP-029, D3-NBP-040): a pulseless
 * snapshot, an armed failure or the result. A pulseless snapshot is not an instructor failure and
 * keeps an armed one armed (OQ-2442).
 */
function finished(step: NibpStep, input: NibpInput, run: NibpRun, atMs: number): NibpStep {
  const { systolic, diastolic } = input.patient;
  if (systolic === undefined || diastolic === undefined) {
    return endPulseless(step, atMs, run.stepMmHg);
  }
  return step.armed === undefined
    ? endWithResult(step, input, atMs, run.stepMmHg, { systolic, diastolic })
    : endWithFailure(step, step.armed, atMs, run.stepMmHg);
}

/** The cuff re-inflates once, after the first step, at 20 mmHg/s to the searched pressure (D3-NBP-022). */
function reinflate(step: NibpStep, run: NibpRun, searchMmHg: number, atMs: number): NibpStep {
  const cuff = rampTo(run.stepMmHg, searchMmHg, INFLATION_RATE_MMHG_PER_S, atMs);
  return withState(step, {
    run: { ...run, reinflating: true },
    cuff,
    eventAt: atMs + rampDurationMs(cuff),
  });
}

/** The hold of a step ended, or the re-inflation reached its pressure (NB09, D3-NBP-022 to D3-NBP-024). */
function stepElapsed(step: NibpStep, input: NibpInput, run: NibpRun, atMs: number): NibpStep {
  if (run.reinflating) {
    const targetMmHg = run.searchMmHg ?? run.targetMmHg;
    return firstStep(step, input, { ...run, targetMmHg, searchMmHg: undefined }, atMs);
  }
  if (run.stepMmHg <= endPressure(input.patient.diastolic)) {
    return finished(step, input, run, atMs);
  }
  if (run.searchMmHg !== undefined) {
    return reinflate(step, run, run.searchMmHg, atMs);
  }
  const stepMmHg = Math.max(run.stepMmHg - STEP_MMHG, 0);
  return withState(step, {
    run: { ...run, stepMmHg },
    cuff: holdAt(stepMmHg, atMs),
    eventAt: atMs + stepHoldMs(input.patient.hr),
  });
}

/**
 * The cuff is empty after venting (NB15): `idle`, and a start that was kept during the venting
 * enters `starting` in this frame.
 *
 * @param step - The step in `venting`.
 * @param input - The settings and the patient.
 * @param atMs - The session time the cuff reached 0.
 * @returns The step.
 */
function vented(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const idle = toIdle(step, atMs);
  return idle.state.pending ? beginMeasurement(idle, input, atMs) : idle;
}

/**
 * Handles the event of the measurement that is due at `atMs`: the pump start, the end of the
 * inflation, of a step or of a re-inflation, the empty cuff and the end of the 10 s without a cuff
 * (NB06, NB07, NB08, NB09, NB10, NB11, NB15).
 *
 * @param step - The step.
 * @param input - The settings and the patient.
 * @param atMs - The session time of the event.
 * @returns The step after the event.
 */
export function runEvent(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const { phase, run } = step.state;
  switch (phase) {
    case "starting":
      return run === undefined ? step : pumpStarted(step, run, atMs);
    case "inflating":
      return run === undefined ? step : inflated(step, input, run, atMs);
    case "deflating":
      return run === undefined ? step : stepElapsed(step, input, run, atMs);
    case "venting":
      return vented(step, input, atMs);
    case "noCuff":
      return endCuffLoose(step, atMs);
    case "idle":
      return step;
  }
}
