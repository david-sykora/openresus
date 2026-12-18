import type { NibpFailureKind } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { STAT_GAP_MS, VENT_RATE_MMHG_PER_S } from "./nibp-constants.js";
import { holdAt, pressureAt, rampDurationMs, rampTo } from "./nibp-cuff.js";
import { withEffects, withState } from "./nibp-effects.js";
import { meanOf } from "./nibp-target.js";

import type { NibpEffect, NibpStep } from "./nibp-effects.js";
import type {
  NibpConditionKey,
  NibpEnd,
  NibpInput,
  NibpState,
  PressurePair,
} from "./nibp-model.js";

/**
 * How a measurement ends (04, "NIBP transitions"): with a result, a pulseless snapshot, a failure,
 * a stop or a loose cuff. Every end with a pressure empties the cuff at 50 mmHg/s and goes to
 * `venting`; the loose cuff goes to `idle` at once. The measurement has ended in the frame of its
 * end, the cuff is empty when `eventAt` is reached.
 */

/** The condition of an instructor failure kind (D3-NBP-041, OQ-2175). */
const FAILURE_CONDITIONS: Readonly<Record<NibpFailureKind, NibpConditionKey>> = {
  weakPulse: "nibpWeakSignal",
  motion: "nibpExcessiveMotion",
  timeOut: "nibpTimeOut",
  overpressure: "nibpResetForErr",
  airLeak: "nibpAirLeak",
};

/** The condition a failure kind raises. */
export function conditionOfFailure(kind: NibpFailureKind): NibpConditionKey {
  return entryOf(FAILURE_CONDITIONS, kind);
}

/**
 * STAT after an end: the next STAT start comes 4 s after the cuff is empty (NB15); a STAT whose 5 min
 * ran out during the measurement ends with it (NB16); a stop ends STAT (D3-NBP-016, decided by the
 * caller).
 */
function statAfterEnd(state: NibpState, emptyAtMs: number): NibpState["stat"] {
  const { stat } = state;
  if (stat === undefined || stat.ending) {
    return undefined;
  }
  return { ...stat, gapAt: emptyAtMs + STAT_GAP_MS };
}

/** Ends the running measurement and empties the cuff from a pressure at 50 mmHg/s. */
function endWithVenting(
  step: NibpStep,
  atMs: number,
  pressureMmHg: number,
  end: NibpEnd,
  patch: Partial<NibpState>,
): NibpStep {
  const cuff = rampTo(pressureMmHg, 0, VENT_RATE_MMHG_PER_S, atMs);
  const emptyAt = atMs + rampDurationMs(cuff);
  return withState(step, {
    ...patch,
    phase: "venting",
    run: undefined,
    cuff,
    eventAt: emptyAt,
    lastEnd: end,
    stat: statAfterEnd(step.state, emptyAt),
  });
}

/**
 * The measurement is over and the cuff is empty at `atMs`: `idle`.
 *
 * @param step - The step.
 * @param atMs - The session time.
 * @returns The step in `idle`.
 */
export function toIdle(step: NibpStep, atMs: number): NibpStep {
  return withState(step, {
    phase: "idle",
    run: undefined,
    cuff: holdAt(0, atMs),
    eventAt: undefined,
  });
}

/**
 * The result of the measurement (D3-NBP-026 to D3-NBP-028): the server systolic and diastolic of
 * this frame and the mean, shown, reported and announced with `tone-nibp-done`.
 *
 * @param step - The step.
 * @param input - The settings and the patient.
 * @param atMs - The session time of the result.
 * @param pressureMmHg - The pressure the cuff empties from.
 * @param pair - The server systolic and diastolic of this frame.
 * @returns The step in `venting`.
 */
export function endWithResult(
  step: NibpStep,
  input: NibpInput,
  atMs: number,
  pressureMmHg: number,
  pair: PressurePair,
): NibpStep {
  const systolic = Math.round(pair.systolic);
  const diastolic = Math.round(pair.diastolic);
  const mean = meanOf(pair.systolic, pair.diastolic, input.patient.mean);
  const effects: readonly NibpEffect[] = [
    { kind: "measured", systolic, diastolic, mean, atMs },
    { kind: "done" },
  ];
  const ended = endWithVenting(
    step,
    atMs,
    pressureMmHg,
    { kind: "result", failure: undefined, atMs },
    { lastResult: { systolic, diastolic, mean, atMs }, dashes: false },
  );
  return withEffects(ended, ...effects);
}

/**
 * A pulseless snapshot at the result (D3-NBP-029): no value, `NIBP Measure Failed`, no tone and no
 * device action; an armed failure stays armed (OQ-2442).
 *
 * @param step - The step.
 * @param atMs - The session time.
 * @param pressureMmHg - The pressure the cuff empties from.
 * @returns The step in `venting`.
 */
export function endPulseless(step: NibpStep, atMs: number, pressureMmHg: number): NibpStep {
  return endWithVenting(
    step,
    atMs,
    pressureMmHg,
    { kind: "pulseless", failure: undefined, atMs },
    { dashes: true, condition: { key: "nibpMeasureFailed", sinceMs: atMs } },
  );
}

/**
 * The measurement fails with an instructor failure (D3-NBP-040, D3-NBP-041): no result, no value,
 * the condition of the kind, `nibpFailed`; the armed failure is used up.
 *
 * @param step - The step.
 * @param kind - The failure kind.
 * @param atMs - The session time.
 * @param pressureMmHg - The pressure the cuff empties from.
 * @returns The step in `venting`.
 */
export function endWithFailure(
  step: NibpStep,
  kind: NibpFailureKind,
  atMs: number,
  pressureMmHg: number,
): NibpStep {
  const ended = endWithVenting(
    { ...step, armed: undefined },
    atMs,
    pressureMmHg,
    { kind: "failed", failure: kind, atMs },
    { dashes: true, condition: { key: conditionOfFailure(kind), sinceMs: atMs } },
  );
  return withEffects(ended, { kind: "failed", failure: kind, atMs });
}

/**
 * Stops the running measurement (D3-NBP-011): no result, the previous values stay, no tone, no
 * device action, an armed failure stays armed; the cuff empties from its pressure now. A stop never
 * keeps STAT running (D3-NBP-016, NB13, NB17): the caller ends STAT where it must.
 *
 * @param step - The step with a running measurement.
 * @param atMs - The session time.
 * @returns The step in `venting`.
 */
export function endStopped(step: NibpStep, atMs: number): NibpStep {
  return endWithVenting(
    step,
    atMs,
    pressureAt(step.state.cuff, atMs),
    { kind: "stopped", failure: undefined, atMs },
    {},
  );
}

/**
 * The measurement ends because the cuff is off the patient (D3-NBP-043, D3-NBP-044): the pressure is
 * 0 at once, `NIBP Loose Cuff` is active, the previous values stay, no device action; an armed
 * failure stays armed. STAT goes on 4 s later (OQ-2439).
 *
 * @param step - The step.
 * @param atMs - The session time.
 * @returns The step in `idle`.
 */
export function endCuffLoose(step: NibpStep, atMs: number): NibpStep {
  const ended = withState(step, {
    condition: { key: "nibpLooseCuff", sinceMs: atMs },
    lastEnd: { kind: "cuffLoose", failure: undefined, atMs },
    stat: statAfterEnd(step.state, atMs),
  });
  return toIdle(ended, atMs);
}
