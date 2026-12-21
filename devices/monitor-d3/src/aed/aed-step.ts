import { releaseCharge } from "../therapy/charge-model.js";
import { isShockRefused } from "../therapy/impedance.js";
import { removeChargeSilently } from "../therapy/manual-step.js";
import { withShockTime } from "../therapy/shock-times.js";
import { unchanged } from "../therapy/therapy-model.js";
import { electrodesOf, isShockAdvised } from "./aed-decision.js";
import { analysisOrWaiting, enteredAed } from "./aed-flow.js";
import { isPausable } from "./aed-model.js";
import {
  analysisStep,
  cprStep,
  impedanceHighStep,
  shockDeliveredStep,
  waitingStep,
} from "./aed-phases.js";

import type { TherapyEffect } from "../therapy/therapy-effects.js";
import type { TherapyInput, TherapyState, TherapyStep } from "../therapy/therapy-model.js";
import type { AedPhase, AedState } from "./aed-model.js";
import type { PhaseStep } from "./aed-phases.js";

/** The first state of the AED protocol (AE01 to AE04, D3-AED-004, D3-AED-085): the initial CPR, else by the electrodes. */
function firstStep(input: TherapyInput, nowMs: number): PhaseStep {
  const { initialCprTimeS } = input.aed;
  return initialCprTimeS === "off"
    ? analysisOrWaiting(input, 0, nowMs)
    : cprStep(initialCprTimeS, nowMs);
}

/**
 * Entering AED mode (AE01 to AE04, D3-AED-001 to D3-AED-004, D3-AED-007): a charge of any owner is
 * removed silently with no text, the protocol starts from the beginning with the series count 0; the
 * shock counter of the mission stays (D3-AED-005). Sync ends with Manual Defib mode (`leaveManual`).
 *
 * @param state - The therapy.
 * @param input - The setup, the cable and the pads.
 * @param nowMs - The clock time of the entry.
 * @returns The therapy in AED mode.
 */
export function enterAed(state: TherapyState, input: TherapyInput, nowMs: number): TherapyStep {
  const removed = removeChargeSilently(state);
  return enteredAed(
    { ...removed.state, manual: undefined },
    firstStep(input, nowMs),
    removed.effects,
  );
}

/**
 * Leaving AED mode (AE34, D3-AED-007): an analysis stops without `analysisDecided`, the charge is
 * removed silently, the timers end with the state and the voice queue is cleared (D3-SND-026). The
 * metronome is stopped by the machine's exit action.
 *
 * @param state - The therapy.
 * @returns The therapy without AED state.
 */
export function leaveAed(state: TherapyState): TherapyStep {
  const removed = removeChargeSilently(state);
  return {
    state: { ...removed.state, aed: undefined },
    effects: [...removed.effects, { kind: "clearVoices" }],
  };
}

/**
 * `Pause for CPR` (AE13, AE18, AE25, D3-AED-037, D3-AED-046, D3-AED-051, D3-AED-067, D3-AED-071):
 * an analysis stops without a decision, a charge is removed silently, the CPR status starts. The
 * armed forced decision stays (D3-AED-077).
 *
 * @param state - The therapy.
 * @param input - The setup.
 * @param nowMs - The clock time of the press.
 * @returns The step; nothing in a state that offers no such key.
 */
export function pauseForCpr(state: TherapyState, input: TherapyInput, nowMs: number): TherapyStep {
  if (state.aed === undefined || !isPausable(state.aed.phase)) {
    return unchanged(state);
  }
  const removed = removeChargeSilently(state);
  return enteredAed(removed.state, cprStep(input.aed.cprTimeS, nowMs), removed.effects);
}

/**
 * `Resume Analyzing` (AE31, AE32, D3-AED-080): the CPR status ends at once as at the end of its
 * countdown: the metronome stops and an analysis starts, or the electrodes are asked for.
 *
 * @param state - The therapy.
 * @param input - The setup, the cable and the pads.
 * @param nowMs - The clock time of the press.
 * @returns The step; nothing outside the CPR status.
 */
export function resumeAnalyzing(
  state: TherapyState,
  input: TherapyInput,
  nowMs: number,
): TherapyStep {
  if (state.aed?.phase !== "cpr") {
    return unchanged(state);
  }
  return endCpr(state, input, nowMs);
}

/**
 * The end of the CPR status (AE31, AE32, D3-AED-079, D3-AED-083): the metronome stops.
 *
 * @param state - The therapy in the CPR status.
 * @param input - The setup, the cable and the pads.
 * @param atMs - The time the status ends.
 * @returns The step.
 */
export function endCpr(state: TherapyState, input: TherapyInput, atMs: number): TherapyStep {
  const stop: TherapyEffect = { kind: "metronome", action: "stop" };
  return enteredAed(state, analysisOrWaiting(input, 0, atMs), [stop]);
}

/**
 * A press of Shock in the AED mode (AE20, AE21, D3-AED-047, D3-AED-048, D3-AED-053): only in
 * `aed.charged`. With the impedance allowing it the shock is delivered as in 07 (counter + 1,
 * `defibrillate` with the energy charged, `synchronized: false`); above 300 ohm or without the pads
 * nothing is sent and `aed.impedanceHigh` follows.
 *
 * @param state - The therapy.
 * @param input - The pads and the impedance.
 * @param nowMs - The clock time of the press.
 * @returns The step.
 */
export function pressAedShock(
  state: TherapyState,
  input: TherapyInput,
  nowMs: number,
): TherapyStep {
  const { aed, charge } = state;
  if (aed?.phase !== "charged" || charge === undefined) {
    return unchanged(state);
  }
  const result = releaseCharge(charge, state.shocks, {
    refused: isShockRefused({ padsOn: input.padsOn, ohm: input.impedanceOhm }),
    synchronized: false,
    atMs: nowMs,
  });
  const next = result.delivered
    ? shockDeliveredStep(aed.series + 1, nowMs, charge.energyJ)
    : impedanceHighStep(aed.series, nowMs);
  const shockTimesMs = result.delivered
    ? withShockTime(state.shockTimesMs, nowMs)
    : state.shockTimesMs;
  return enteredAed(
    { ...state, charge: undefined, shocks: result.shocks, shockTimesMs },
    next,
    result.effects,
  );
}

/** The state a lost electrode sends the AED to; the charge is removed silently where there is one. */
function lostElectrodes(
  state: TherapyState,
  aed: AedState,
  input: TherapyInput,
  nowMs: number,
): TherapyStep {
  const electrodes = electrodesOf(input);
  if (electrodes === "usable") {
    return unchanged(state);
  }
  const removed = removeChargeSilently(state);
  return enteredAed(
    removed.state,
    waitingStep(electrodes, input.aed, aed.series, nowMs),
    removed.effects,
  );
}

/** The phases that stop at once when the electrodes are lost (D3-AED-025 to D3-AED-027). */
const STOPS_AT_LOSS: readonly AedPhase[] = [
  "analyzing",
  "shockAdvised",
  "charging",
  "charged",
  "nsaMonitor",
];

/**
 * The pads cable or the pads changed (AE05 to AE07, AE09, AE19, D3-AED-020, D3-AED-024 to
 * D3-AED-028): the states that wait for the electrodes follow them (usable gives an analysis at
 * once, the cable first and then the pads); an analysis, the charge states and the monitoring stop
 * without a decision when they are lost, a charge is removed silently; `cpr`, `shockDelivered`,
 * `noShock` and `impedanceHigh` run to their end.
 *
 * @param state - The therapy.
 * @param input - The cable and the pads in force.
 * @param nowMs - The clock time of the change.
 * @returns The step.
 */
export function electrodesChanged(
  state: TherapyState,
  input: TherapyInput,
  nowMs: number,
): TherapyStep {
  const { aed } = state;
  if (aed === undefined) {
    return unchanged(state);
  }
  if (aed.phase === "connectCable" || aed.phase === "applyPads") {
    const electrodes = electrodesOf(input);
    if (electrodes === "usable") {
      return enteredAed(state, analysisStep(aed.series, nowMs));
    }
    return electrodes === aed.phase
      ? unchanged(state)
      : enteredAed(state, waitingStep(electrodes, input.aed, aed.series, nowMs));
  }
  return STOPS_AT_LOSS.includes(aed.phase)
    ? lostElectrodes(state, aed, input, nowMs)
    : unchanged(state);
}

/**
 * A patient snapshot arrived (AE16, AE29, D3-AED-043, D3-AED-044, D3-AED-070): in `shockAdvised`,
 * `charging` and `charged` the shared decision without override is evaluated; when it gives no
 * shock the charge is removed silently and a new analysis starts, unless the decision was forced.
 * In `nsaMonitor` a shock decision starts an analysis.
 *
 * @param state - The therapy.
 * @param input - The latest snapshot.
 * @param nowMs - The clock time.
 * @returns The step.
 */
export function snapshotChanged(
  state: TherapyState,
  input: TherapyInput,
  nowMs: number,
): TherapyStep {
  const { aed } = state;
  if (aed === undefined) {
    return unchanged(state);
  }
  if (aed.phase === "nsaMonitor") {
    return isShockAdvised(input)
      ? enteredAed(state, analysisStep(aed.series, nowMs))
      : unchanged(state);
  }
  const charging =
    aed.phase === "shockAdvised" || aed.phase === "charging" || aed.phase === "charged";
  if (!charging || aed.forced || isShockAdvised(input)) {
    return unchanged(state);
  }
  const removed = removeChargeSilently(state);
  return enteredAed(removed.state, analysisStep(aed.series, nowMs), removed.effects);
}
