import { monitorB8FactoryProfile } from "@openresus/protocol";

import { pressureAt } from "./nibp-cuff.js";
import { FRESH_NIBP } from "./nibp-model.js";
import { advanceNibp } from "./nibp-step.js";

import type { NibpSettings } from "./nibp-constants.js";
import type { NibpStep } from "./nibp-effects.js";
import type { NibpInput, NibpPatient } from "./nibp-model.js";

/** The factory NIBP settings: cycle 15 min, volume 3, initial pressure 135 (B8-SET-120 to B8-SET-125). */
export const FACTORY_NIBP: NibpSettings = monitorB8FactoryProfile.nibp;

/** One second in ms, for readable times. */
export const SECOND = 1000;

/** One minute in ms. */
export const MINUTE = 60_000;

/** The patient of the example of B8-NBP-026: 126/81 mmHg at 60 per minute, the cuff on. */
export const EXAMPLE_PATIENT: NibpPatient = {
  cuffOn: true,
  hr: 60,
  systolic: 126,
  diastolic: 81,
  mean: undefined,
};

/**
 * The input of a step.
 *
 * @param patient - Fields of the patient to change.
 * @param settings - Fields of the NIBP settings to change.
 * @returns The input.
 */
export function inputWith(
  patient: Partial<NibpPatient> = {},
  settings: Partial<NibpSettings> = {},
): NibpInput {
  return {
    settings: { ...FACTORY_NIBP, ...settings },
    patient: { ...EXAMPLE_PATIENT, ...patient },
    localOffsetMs: 0,
  };
}

/** A step that has not measured: the fresh state, nothing armed. */
export function freshStep(): NibpStep {
  return { state: FRESH_NIBP, armed: undefined, effects: [] };
}

/** A step that forgets the effects so far, so that a test reads only what the next command adds. */
export function withoutEffects(step: NibpStep): NibpStep {
  return { ...step, effects: [] };
}

/**
 * The cuff pressure shown at a time, rounded.
 *
 * @param step - The step.
 * @param nowMs - The clock time.
 * @param input - The input, for the advance to that time.
 * @returns The rounded pressure; `undefined` when `Cuff` is not shown.
 */
export function cuffShownAt(step: NibpStep, input: NibpInput, nowMs: number): number | undefined {
  const advanced = advanceNibp(step, input, nowMs);
  return advanced.state.phase === "idle"
    ? undefined
    : Math.round(pressureAt(advanced.state.cuff, nowMs));
}
