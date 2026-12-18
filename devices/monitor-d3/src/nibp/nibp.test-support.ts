import type { NibpFailureKind } from "@openresus/protocol";

import { FRESH_NIBP } from "./nibp-model.js";
import { advanceNibp } from "./nibp-step.js";

import type { NibpCategory } from "./nibp-constants.js";
import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput, NibpPatient, NibpState } from "./nibp-model.js";
import type { NibpInterval } from "./nibp-settings.js";

/** A patient with the cuff on and 120/80, HR 60 (the example of D3-NBP-025). */
export const PATIENT_120_80: NibpPatient = {
  cuffOn: true,
  hr: 60,
  systolic: 120,
  diastolic: 80,
  mean: 93,
};

/** What a test can change in the input of a step. */
export interface InputOverrides {
  readonly interval?: NibpInterval;
  readonly initialPressureMmHg?: number;
  readonly category?: NibpCategory;
  readonly patient?: Partial<NibpPatient>;
}

/**
 * The input of a step: `Adu`, initial pressure 160, `Manual`, the patient of D3-NBP-025.
 *
 * @param overrides - What to change.
 * @returns The input.
 */
export function inputOf(overrides: InputOverrides = {}): NibpInput {
  return {
    settings: {
      interval: overrides.interval ?? "manual",
      initialPressureMmHg: overrides.initialPressureMmHg ?? 160,
    },
    category: overrides.category ?? "adult",
    patient: { ...PATIENT_120_80, ...overrides.patient },
  };
}

/**
 * A step in a state.
 *
 * @param state - The NIBP state; fresh by default.
 * @param armed - The armed failure.
 * @returns The step.
 */
export function stepOf(state: NibpState = FRESH_NIBP, armed?: NibpFailureKind): NibpStep {
  return { state, armed, effects: [] };
}

/**
 * Runs the NIBP to a time.
 *
 * @param step - The step.
 * @param input - The input.
 * @param atMs - The session time.
 * @returns The step at that time.
 */
export function runTo(step: NibpStep, input: NibpInput, atMs: number): NibpStep {
  return advanceNibp(step, input, atMs);
}
