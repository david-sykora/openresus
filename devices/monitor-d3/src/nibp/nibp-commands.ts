import type { NibpFailureKind } from "@openresus/protocol";

import { holdAt, pressureAt } from "./nibp-cuff.js";
import { withState } from "./nibp-effects.js";
import { endCuffLoose, endStopped, endWithFailure } from "./nibp-ends.js";
import { beginMeasurement } from "./nibp-measure.js";
import { isMeasuring } from "./nibp-model.js";
import { regridSeries, pauseSeries, resumeSeries, startSeries } from "./nibp-schedule.js";
import { advanceNibp } from "./nibp-step.js";

import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput } from "./nibp-model.js";
import type { NibpSettings } from "./nibp-settings.js";

/**
 * What the key, the menu, the instructor, the cuff and the mode do to the NIBP (04, "Starting and
 * stopping", "NIBP Setup and other modes", "Failures and cuff states"). Every command first brings
 * the state up to the time of the command and settles the events it makes due at once (an empty
 * cuff of 0 mmHg).
 */

/** Ends STAT; a kept start of STAT goes with it (D3-NBP-016). */
function withoutStat(step: NibpStep): NibpStep {
  return withState(step, { stat: undefined });
}

/** Stops the running measurement and ends STAT (NB13, D3-NBP-016); the series goes on (D3-NBP-013). */
function stopRunning(step: NibpStep, nowMs: number): NibpStep {
  const stopped = isMeasuring(step.state) ? endStopped(step, nowMs) : step;
  return withState(withoutStat(stopped), { pending: false });
}

/**
 * The `nibp` key (D3-NBP-010 to D3-NBP-013, D3-NBP-016, NB01, NB02, NB13): a measurement that runs
 * is stopped (the series goes on, STAT ends); while STAT waits for its next start the key ends STAT
 * and starts nothing (OQ-2439); otherwise a measurement starts and, with an `Interval` other than
 * `Manual` and no series yet, the series (OQ-2437). While the cuff empties the start is kept.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings, the category and the patient.
 * @param nowMs - The session time of the key.
 * @returns The step.
 */
export function pressKey(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  let next: NibpStep;
  if (ready.state.stat !== undefined || isMeasuring(ready.state)) {
    next = stopRunning(ready, nowMs);
  } else {
    const series = ready.state.series ?? startSeries(nowMs, input.settings.interval);
    const started = withState(ready, { series });
    next =
      started.state.phase === "venting"
        ? withState(started, { pending: true })
        : beginMeasurement(started, input, nowMs);
  }
  return advanceNibp(next, input, nowMs);
}

/**
 * `NIBP STAT` selected (D3-NBP-015, D3-NBP-016, NB04): with STAT off a running measurement is
 * stopped without result and STAT starts at once; with STAT on it ends and the running measurement
 * stops. The series goes on its schedule in both cases.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings, the category and the patient.
 * @param nowMs - The session time of the selection.
 * @returns The step.
 */
export function selectStat(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  if (ready.state.stat !== undefined) {
    return advanceNibp(stopRunning(ready, nowMs), input, nowMs);
  }
  const stopped = isMeasuring(ready.state) ? endStopped(ready, nowMs) : ready;
  const started = withState(stopped, {
    stat: { startedAt: nowMs, gapAt: undefined, ending: false },
    pending: stopped.state.phase === "venting",
  });
  return advanceNibp(
    started.state.phase === "venting" ? started : beginMeasurement(started, input, nowMs),
    input,
    nowMs,
  );
}

/**
 * The instructor arms a failure for the next measurement that reaches its result, or clears it
 * (D3-NBP-040).
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param kind - The failure; `undefined` clears.
 * @returns The step.
 */
export function armFailure(step: NibpStep, kind: NibpFailureKind | undefined): NibpStep {
  return { ...step, armed: kind };
}

/** The phases in which the pump or the held pressure can fail or lose the cuff (NB12, NB14). */
function underPressure(step: NibpStep): boolean {
  const { phase } = step.state;
  return phase === "starting" || phase === "inflating" || phase === "deflating";
}

/**
 * The instructor fails the running measurement at once; the armed failure is cleared with it
 * (D3-NBP-040, NB12). Nothing happens while none runs, and `noCuff` has no row in NB12.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings, the category and the patient.
 * @param kind - The failure kind.
 * @param nowMs - The session time.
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
 * The patient changed: a cuff taken off during a measurement ends it at once (D3-NBP-044, NB14);
 * off while none runs it gives no text.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings, the category and the patient.
 * @param nowMs - The session time.
 * @returns The step.
 */
export function observeCuff(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  return !input.patient.cuffOn && underPressure(ready)
    ? advanceNibp(endCuffLoose(ready, nowMs), input, nowMs)
    : ready;
}

/**
 * The NIBP settings changed (D3-NBP-013, D3-NBP-014, D3-NBP-032): a new `Interval` applies from the
 * next start, counted from the start of the last automatic measurement; `Manual` ends the series
 * and a running measurement completes. A new `Initial Pressure` applies to the next measurement,
 * the running one has its pressure already.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings in force now, the category and the patient.
 * @param previous - The NIBP settings before the change.
 * @param nowMs - The session time.
 * @returns The step.
 */
export function settingsChanged(
  step: NibpStep,
  input: NibpInput,
  previous: NibpSettings,
  nowMs: number,
): NibpStep {
  // A start that is due but not yet handled belongs to the settings before the change (D3-NBP-013).
  const ready = advanceNibp(step, { ...input, settings: previous }, nowMs);
  if (previous.interval === input.settings.interval) {
    return advanceNibp(ready, input, nowMs);
  }
  const series = regridSeries(ready.state.series, input.settings.interval, nowMs);
  return advanceNibp(withState(ready, { series }), input, nowMs);
}

/**
 * AED mode was entered (NB17, D3-NBP-052): a running measurement stops without result, the series
 * is paused and STAT ends.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings, the category and the patient.
 * @param nowMs - The session time of the entry.
 * @returns The step.
 */
export function aedEntered(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const stopped = stopRunning(advanceNibp(step, input, nowMs), nowMs);
  return advanceNibp(
    withState(stopped, { series: pauseSeries(stopped.state.series, nowMs) }),
    input,
    nowMs,
  );
}

/**
 * AED mode was left (NB18, D3-NBP-052): the series continues one interval after the entry, at once
 * when that time has passed; a STAT that ended does not resume.
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param input - The settings, the category and the patient.
 * @param nowMs - The session time of leaving.
 * @returns The step.
 */
export function aedLeft(step: NibpStep, input: NibpInput, nowMs: number): NibpStep {
  const ready = advanceNibp(step, input, nowMs);
  const series = resumeSeries(ready.state.series, input.settings.interval, nowMs);
  return advanceNibp(withState(ready, { series }), input, nowMs);
}

/**
 * The device leaves the main screen (D3-PWR-021, OQ-2438): a running measurement stops without
 * result and without an action, the cuff is empty, the series and STAT end; the results stay for a
 * switch-off that is cancelled (D3-PWR-022).
 *
 * @param step - The state, the armed failure and the effects so far.
 * @param nowMs - The session time.
 * @returns The step.
 */
export function leftMainScreen(step: NibpStep, nowMs: number): NibpStep {
  return withState(step, {
    phase: "idle",
    run: undefined,
    cuff: holdAt(0, nowMs),
    eventAt: undefined,
    pending: false,
    series: undefined,
    stat: undefined,
  });
}
