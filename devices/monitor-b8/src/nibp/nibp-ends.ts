import type { NibpFailureKind } from "@openresus/protocol";

import { entryOf } from "../lookup.js";
import { STAT_GAP_MS, VENT_RATE_MMHG_PER_S } from "./nibp-constants.js";
import { holdAt, pressureAt, rampDurationMs, rampTo } from "./nibp-cuff.js";
import { withEffects, withState } from "./nibp-effects.js";
import { cycleGridOf, settleAuto } from "./nibp-schedule.js";
import { meanOf } from "./nibp-target.js";

import type { NibpEffect, NibpStep } from "./nibp-effects.js";
import type { NibpEnd, NibpInput, NibpMessageKey, NibpState, PressurePair } from "./nibp-model.js";

/**
 * How a measurement ends (04, "NIBP transitions"): with a result, a pulseless snapshot, a failure,
 * a cancel or `Cuff loose`. Every end of a measurement with venting empties the cuff at 50 mmHg/s
 * and goes to `venting`; the end without a pressure goes to `idle` at once.
 */

/** The window message of a failure kind (B8-NBP-061, B8-MSG-016). */
const FAILURE_MESSAGES: Readonly<Record<NibpFailureKind, NibpMessageKey>> = {
  weakPulse: "nibpWeakPulsation",
  motion: "nibpArtifacts",
  timeOut: "nibpLongMeasTime",
  overpressure: "nibpCuffOverpress",
  airLeak: "nibpAirLeakage",
};

/** The next STAT start comes 4 s after a result, a failure or a `Cuff loose` end (B8-NBP-050). */
function statAfterEnd(state: NibpState, atMs: number): NibpState["stat"] {
  return state.stat === undefined ? undefined : { ...state.stat, gapAt: atMs + STAT_GAP_MS };
}

/**
 * Ends the running measurement and empties the cuff from a pressure at 50 mmHg/s (B8-NBP-013,
 * B8-NBP-025, B8-NBP-061). The measurement has ended in this frame; the cuff is empty
 * when `eventAt` is reached.
 */
function endWithVenting(
  step: NibpStep,
  atMs: number,
  pressureMmHg: number,
  end: NibpEnd,
  patch: Partial<NibpState>,
): NibpStep {
  const cuff = rampTo(pressureMmHg, 0, VENT_RATE_MMHG_PER_S, atMs);
  return withState(step, {
    ...patch,
    phase: "venting",
    run: undefined,
    cuff,
    eventAt: atMs + rampDurationMs(cuff),
    lastEnd: end,
    stat: end.kind === "cancelled" ? step.state.stat : statAfterEnd(step.state, atMs),
  });
}

/**
 * The measurement is over and the cuff is empty at `atMs`: `idle`, the end time for the 30 s rule and
 * the next automatic start settled against it (B8-NBP-042).
 *
 * @param step - The step.
 * @param input - The settings and the patient.
 * @param atMs - The clock time.
 * @returns The step in `idle`.
 */
export function toIdle(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const { auto } = step.state;
  return withState(step, {
    phase: "idle",
    run: undefined,
    cuff: holdAt(0, atMs),
    eventAt: undefined,
    endedAt: atMs,
    auto: auto === undefined ? undefined : settleAuto(auto, atMs, atMs, cycleGridOf(input)),
  });
}

/**
 * The result of the measurement (B8-NBP-025 to B8-NBP-029): the server systolic and diastolic of this
 * frame and the mean, shown, reported and announced with the completed tone.
 *
 * @param step - The step.
 * @param input - The settings and the patient, with a systolic and a diastolic.
 * @param atMs - The clock time of the result.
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
  const result = { systolic, diastolic, mean, atMs, mode: step.state.mode };
  const effects: readonly NibpEffect[] = [
    { kind: "measured", systolic, diastolic, mean, atMs },
    { kind: "done", volume: input.settings.completedVolume },
  ];
  const ended = endWithVenting(
    step,
    atMs,
    pressureMmHg,
    { kind: "result", failure: undefined, atMs },
    { lastResult: result, dashes: false, message: undefined, previousSystolic: systolic },
  );
  return withEffects(ended, ...effects);
}

/**
 * A pulseless snapshot at the result (B8-NBP-030): dashes and `Weak pulsation`, no tone and no device
 * action.
 *
 * @param step - The step.
 * @param atMs - The clock time.
 * @param pressureMmHg - The pressure the cuff empties from.
 * @returns The step in `venting`.
 */
export function endPulseless(step: NibpStep, atMs: number, pressureMmHg: number): NibpStep {
  return endWithVenting(
    step,
    atMs,
    pressureMmHg,
    { kind: "pulseless", failure: undefined, atMs },
    { dashes: true, message: "nibpWeakPulsation" },
  );
}

/**
 * The measurement fails with an instructor failure (B8-NBP-060, B8-NBP-061): no result, dashes, the
 * message of the kind, `nibpFailed`; the armed failure is used up.
 *
 * @param step - The step.
 * @param kind - The failure kind.
 * @param atMs - The clock time.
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
    { dashes: true, message: entryOf(FAILURE_MESSAGES, kind) },
  );
  return withEffects(ended, { kind: "failed", failure: kind, atMs });
}

/**
 * Cancels the running measurement (B8-NBP-013): no result, the previous values stay, no tone, no
 * device action; the cuff empties from its pressure now.
 *
 * @param step - The step with a running measurement.
 * @param atMs - The clock time.
 * @returns The step in `venting`.
 */
export function endCancelled(step: NibpStep, atMs: number): NibpStep {
  return endWithVenting(
    step,
    atMs,
    pressureAt(step.state.cuff, atMs),
    { kind: "cancelled", failure: undefined, atMs },
    {},
  );
}

/**
 * The measurement ends because the cuff is off the patient (B8-NBP-063, B8-NBP-064): the pressure is
 * 0 at once, the message is `Cuff loose`, the previous values stay, no device action; an armed
 * failure stays armed.
 *
 * @param step - The step.
 * @param input - The settings and the patient.
 * @param atMs - The clock time.
 * @returns The step in `idle`.
 */
export function endCuffLoose(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  const ended = withState(step, {
    message: "nibpCuffLoose",
    lastEnd: { kind: "cuffLoose", failure: undefined, atMs },
    stat: statAfterEnd(step.state, atMs),
  });
  return toIdle(ended, input, atMs);
}
