import type { NibpFailureKind } from "@openresus/protocol";

import { pressureAt } from "./nibp-cuff.js";
import { withState } from "./nibp-effects.js";
import { endCancelled, endCuffLoose, endWithFailure } from "./nibp-ends.js";
import { beginMeasurement } from "./nibp-measure.js";
import { isMeasuring } from "./nibp-model.js";
import { cycleGridOf, gridAfter, settleAuto } from "./nibp-schedule.js";
import { advanceNibp } from "./nibp-step.js";

import type { NibpSettings } from "./nibp-constants.js";
import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput } from "./nibp-model.js";

/**
 * What the keys, the menu, the instructor and the cuff do to the NIBP (04, "Starting and stopping",
 * "STAT", "Failures and cuff states"). Every command first brings the state up to the time of the
 * command and settles the events it makes due at once (an empty cuff of 0 mmHg).
 */

/** Cancels the running measurement; while STAT runs this ends STAT (B8-NBP-013, B8-NBP-052). */
function cancelRunning(step: NibpStep, atMs: number): NibpStep {
  const ended = endCancelled(step, atMs);
  return step.state.stat === undefined ? ended : withState(ended, { stat: undefined });
}

/**
 * The key `NIBP Start` / `NIBP Cancel` and the menu button `Start Manual NIBP` / `Cancel NIBP`
 * (B8-NBP-010, B8-NBP-012, B8-NBP-014): a measurement that runs is cancelled; otherwise a manual
 * measurement starts, in the frame the cuff is empty while it vents.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings and the patient.
 * @param nowMs - The clock time of the touch.
 * @returns The step.
 */
export function pressStart(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  let next: NibpStep;
  if (isMeasuring(ready.state)) {
    next = cancelRunning(ready, nowMs);
  } else if (ready.state.phase === "venting") {
    next = withState(ready, { pending: "manual" });
  } else {
    next = beginMeasurement(ready, input, "manual", nowMs);
  }
  return advanceNibp(next, input, nowMs);
}

/** Ends NIBP Auto: a running automatic measurement is cancelled (B8-NBP-011). */
function stopAuto(step: NibpStep, nowMs: number): NibpStep {
  const { state } = step;
  const ended = withState(step, {
    auto: undefined,
    pending: state.pending === "auto" ? undefined : state.pending,
  });
  return isMeasuring(state) && state.mode === "auto" ? endCancelled(ended, nowMs) : ended;
}

/** Starts NIBP Auto: the first measurement at once when none runs and STAT is off (B8-NBP-011, B8-NBP-041, B8-NBP-051). */
function startAuto(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const started = withState(step, { auto: { lastStartAt: nowMs, dueAt: nowMs } });
  const { phase, stat } = started.state;
  if (stat !== undefined || isMeasuring(started.state)) {
    return started;
  }
  return phase === "venting"
    ? withState(started, { pending: "auto" })
    : beginMeasurement(started, input, "auto", nowMs);
}

/**
 * The key `NIBP Auto Start` / `NIBP Auto Stop` and the menu button `Start Cycling` / `Stop Cycling`
 * (B8-NBP-011, B8-NBP-012).
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings and the patient.
 * @param nowMs - The clock time of the touch.
 * @returns The step.
 */
export function pressAuto(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  const next =
    ready.state.auto === undefined ? startAuto(ready, input, nowMs) : stopAuto(ready, nowMs);
  return advanceNibp(next, input, nowMs);
}

/** Ends STAT, cancels the running measurement and lets NIBP Auto resume at once (B8-NBP-052). */
function stopStat(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const { state } = step;
  const ended = withState(step, {
    stat: undefined,
    pending: state.pending === "stat" ? undefined : state.pending,
  });
  if (isMeasuring(state)) {
    return endCancelled(ended, nowMs);
  }
  const { auto } = state;
  return auto === undefined || state.phase !== "idle"
    ? ended
    : withState(ended, {
        auto: settleAuto(auto, state.endedAt, nowMs, cycleGridOf(input)),
      });
}

/** Starts STAT: a running measurement is cancelled without a result and the first STAT measurement follows at once (B8-NBP-050). */
function startStat(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const started = withState(step, { stat: { startedAt: nowMs, gapAt: undefined } });
  if (isMeasuring(started.state)) {
    return withState(endCancelled(started, nowMs), { pending: "stat" });
  }
  return started.state.phase === "venting"
    ? withState(started, { pending: "stat" })
    : beginMeasurement(started, input, "stat", nowMs);
}

/**
 * The menu button `Start STAT` / `Stop STAT` (B8-NBP-012, B8-NBP-050 to B8-NBP-053): a new 5 min period
 * only starts after the previous one ended.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings and the patient.
 * @param nowMs - The clock time of the touch.
 * @returns The step.
 */
export function pressStat(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  const next =
    ready.state.stat === undefined ? startStat(ready, input, nowMs) : stopStat(ready, input, nowMs);
  return advanceNibp(next, input, nowMs);
}

/**
 * The instructor arms a failure for the next measurement that reaches its result, or clears it
 * (B8-NBP-060).
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param kind - The failure; `undefined` clears.
 * @returns The step.
 */
export function armFailure(step: NibpStep, kind: NibpFailureKind | undefined): NibpStep {
  return { ...step, armed: kind };
}

/** The phases in which the pump or the held pressure can fail or lose the cuff (04, "NIBP transitions"). */
function underPressure(step: NibpStep): boolean {
  const { phase } = step.state;
  return phase === "starting" || phase === "inflating" || phase === "deflating";
}

/**
 * The instructor fails the running measurement at once; the armed failure is cleared with it
 * (B8-NBP-060). Nothing happens while none runs.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings and the patient.
 * @param kind - The failure kind.
 * @param nowMs - The clock time.
 * @returns The step.
 */
export function failNow(
  step: NibpStep,
  input: NibpInput,
  kind: NibpFailureKind,
  nowMs: number,
): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  if (!underPressure(ready)) {
    return ready;
  }
  const failed = endWithFailure(ready, kind, nowMs, pressureAt(ready.state.cuff, nowMs));
  return advanceNibp(failed, input, nowMs);
}

/**
 * The patient changed: a cuff taken off during a measurement ends it at once (B8-NBP-064); off
 * while none runs it gives no message (B8-NBP-065).
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings and the patient.
 * @param nowMs - The clock time.
 * @returns The step.
 */
export function observeCuff(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  return !input.patient.cuffOn && underPressure(ready)
    ? advanceNibp(endCuffLoose(ready, input, nowMs), input, nowMs)
    : ready;
}

/**
 * The NIBP settings changed (B8-NBP-043, B8-NBP-022): a new cycle time applies from the next start on
 * the new grid from now; a new `Init. Pressure` or `Auto Initial Inflate` makes the next measurement
 * inflate to the initial pressure again. `Cuff Size` has one value, the adult cuff (MD-7), so it
 * never changes.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings in force now and the patient.
 * @param previous - The NIBP settings before the change.
 * @param nowMs - The clock time.
 * @returns The step.
 */
export function settingsChanged(
  step: NibpStep,
  input: NibpInput,
  previous: NibpSettings,
  nowMs: number,
): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  const { settings } = input;
  const initialChanged =
    previous.initPressureMmHg !== settings.initPressureMmHg ||
    previous.autoInitialInflate !== settings.autoInitialInflate;
  const { auto } = ready.state;
  const grid = cycleGridOf(input);
  const regridded =
    auto !== undefined && previous.cycleTimeMin !== settings.cycleTimeMin
      ? settleAuto({ ...auto, dueAt: gridAfter(nowMs, grid) }, ready.state.endedAt, nowMs, grid)
      : auto;
  return advanceNibp(
    withState(ready, {
      auto: regridded,
      previousSystolic: initialChanged ? undefined : ready.state.previousSystolic,
    }),
    input,
    nowMs,
  );
}
