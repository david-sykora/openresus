import {
  INFLATION_RATE_MMHG_PER_S,
  NO_CUFF_MS,
  PUMP_START_DELAY_MS,
  STEP_MMHG,
} from "./nibp-constants.js";
import { holdAt, rampDurationMs, rampTo } from "./nibp-cuff.js";
import { withState } from "./nibp-effects.js";
import { endCuffLoose, endPulseless, endWithFailure, endWithResult, toIdle } from "./nibp-ends.js";
import { cycleGridOf, gridAfter } from "./nibp-schedule.js";
import { endPressure, searchTarget, stepHoldMs, targetPressure } from "./nibp-target.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput, NibpRun, NibpStartMode } from "./nibp-model.js";

/**
 * The timeline of one measurement (04, "NIBP transitions"): the start, the pump, the inflation, the
 * step deflation with the systolic search, and the end. Each function handles one event of the
 * measurement at the time of that event, so that the times are exact on the injected clock.
 */

/**
 * Starts a measurement (B8-NBP-020, B8-NBP-063): `Cuff 0` in this frame, the pump 1.0 s later; with
 * the cuff off the patient `Cuff 0` for 10 s. The message of the last failure goes (B8-NBP-062).
 *
 * @param step - The step in `idle`.
 * @param input - The settings and the patient.
 * @param mode - How the measurement is started.
 * @param atMs - The clock time of the start.
 * @returns The step with the measurement running.
 */
export function beginMeasurement(
  step: NibpStep,
  input: NibpInput,
  mode: NibpStartMode,
  atMs: number,
): NibpStep {
  const { state } = step;
  const common = {
    mode,
    message: undefined,
    started: true,
    pending: undefined,
    stat: state.stat === undefined ? undefined : { ...state.stat, gapAt: undefined },
    auto:
      mode === "auto" && state.auto !== undefined
        ? { lastStartAt: atMs, dueAt: gridAfter(atMs, cycleGridOf(input)) }
        : state.auto,
    cuff: holdAt(0, atMs),
  };
  if (!input.patient.cuffOn) {
    return withState(step, {
      ...common,
      phase: "noCuff",
      run: undefined,
      eventAt: atMs + NO_CUFF_MS,
    });
  }
  const run: NibpRun = {
    targetMmHg: targetPressure(input.settings, state.previousSystolic),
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

/** The pump starts: the cuff inflates at 25 mmHg/s to the target (B8-NBP-021). */
function pumpStarted(step: NibpStep, run: NibpRun, atMs: number): NibpStep {
  const cuff = rampTo(0, run.targetMmHg, INFLATION_RATE_MMHG_PER_S, atMs);
  return withState(step, { phase: "inflating", cuff, eventAt: atMs + rampDurationMs(cuff) });
}

/** The first step after an inflation: 10 mmHg below the target, held for two beats (B8-NBP-023). */
function firstStep(step: NibpStep, input: NibpInput, run: NibpRun, atMs: number): NibpStep {
  const stepMmHg = Math.max(run.targetMmHg - STEP_MMHG, 0);
  return withState(step, {
    phase: "deflating",
    run: { ...run, stepMmHg, reinflating: false },
    cuff: holdAt(stepMmHg, atMs),
    eventAt: atMs + stepHoldMs(input.patient.hr),
  });
}

/** The inflation reached the target: the first step, with the systolic search armed (B8-NBP-024). */
function inflated(step: NibpStep, input: NibpInput, run: NibpRun, atMs: number): NibpStep {
  const searchMmHg = searchTarget(input.patient.systolic, run.targetMmHg);
  return firstStep(step, input, { ...run, searchMmHg }, atMs);
}

/**
 * The end of the step deflation: a pulseless snapshot, an armed failure or the result (B8-NBP-025 to
 * B8-NBP-030, B8-NBP-060). A pulseless snapshot is not an instructor failure and keeps an armed one
 * armed (OQ-1448).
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

/** The cuff re-inflates once, after the first step, at 25 mmHg/s to the searched pressure (B8-NBP-024). */
function reinflate(step: NibpStep, run: NibpRun, searchMmHg: number, atMs: number): NibpStep {
  const cuff = rampTo(run.stepMmHg, searchMmHg, INFLATION_RATE_MMHG_PER_S, atMs);
  return withState(step, {
    run: { ...run, reinflating: true },
    cuff,
    eventAt: atMs + rampDurationMs(cuff),
  });
}

/** The hold of a step ended, or the re-inflation reached its pressure (B8-NBP-023 to B8-NBP-025). */
function stepElapsed(step: NibpStep, input: NibpInput, run: NibpRun, atMs: number): NibpStep {
  if (run.reinflating) {
    return firstStep(
      step,
      input,
      { ...run, targetMmHg: run.searchMmHg ?? run.targetMmHg, searchMmHg: undefined },
      atMs,
    );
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
 * The cuff is empty after venting: `idle`, and a start that was kept during the venting enters
 * `starting` in this frame; a kept STAT start only while STAT still runs.
 *
 * @param step - The step in `venting`.
 * @param input - The settings and the patient.
 * @param atMs - The clock time the cuff reached 0.
 * @returns The step.
 */
function vented(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const idle = toIdle(step, input, atMs);
  const { pending, stat } = idle.state;
  if (pending === undefined) {
    return idle;
  }
  const cleared = withState(idle, { pending: undefined });
  return pending === "stat" && stat === undefined
    ? cleared
    : beginMeasurement(cleared, input, pending, atMs);
}

/**
 * Handles the event of the measurement that is due at `atMs`: the pump start, the end of the
 * inflation, of a step or of a re-inflation, the empty cuff and the end of the 10 s without a cuff.
 *
 * @param step - The step.
 * @param input - The settings and the patient.
 * @param atMs - The clock time of the event.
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
      return endCuffLoose(step, input, atMs);
    case "idle":
      return step;
  }
}
