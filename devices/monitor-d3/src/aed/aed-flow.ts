import { electrodesOf } from "./aed-decision.js";
import { analysisStep, waitingStep } from "./aed-phases.js";

import type { TherapyEffect } from "../therapy/therapy-effects.js";
import type { TherapyInput, TherapyState, TherapyStep } from "../therapy/therapy-model.js";
import type { PhaseStep } from "./aed-phases.js";

/**
 * The state that follows the end of a timed state or of the CPR status (AE22, AE23, AE31, AE32,
 * AE33): an analysis with usable electrodes, else `aed.connectCable` or `aed.applyPads`.
 *
 * @param input - The setup, the cable and the pads.
 * @param series - The series count kept.
 * @param atMs - The time the state ended.
 * @returns The state and its effects.
 */
export function analysisOrWaiting(input: TherapyInput, series: number, atMs: number): PhaseStep {
  const electrodes = electrodesOf(input);
  return electrodes === "usable"
    ? analysisStep(series, atMs)
    : waitingStep(electrodes, input.aed, series, atMs);
}

/**
 * Puts the AED in a new state: the therapy with that state and the effects of the entry after the
 * effects the caller already has.
 *
 * @param state - The therapy.
 * @param step - The state entered and its effects.
 * @param before - The effects that come first (a removed charge, a stopped metronome).
 * @returns The step.
 */
export function enteredAed(
  state: TherapyState,
  step: PhaseStep,
  before: readonly TherapyEffect[] = [],
): TherapyStep {
  return { state: { ...state, aed: step.aed }, effects: [...before, ...step.effects] };
}
