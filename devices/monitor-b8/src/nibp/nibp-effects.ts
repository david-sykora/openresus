import type { NibpFailureKind } from "@openresus/protocol";

import type { NibpState } from "./nibp-model.js";

/** The device reports a result: `send:nibpMeasured` with the displayed values (B8-NBP-028). */
export interface NibpMeasuredEffect {
  readonly kind: "measured";
  readonly systolic: number;
  readonly diastolic: number;
  readonly mean: number;
  /** The clock time of the result. */
  readonly atMs: number;
}

/** The device reports an instructor failure: `send:nibpFailed` (B8-NBP-061). */
export interface NibpFailedEffect {
  readonly kind: "failed";
  readonly failure: NibpFailureKind;
  /** The clock time of the failure. */
  readonly atMs: number;
}

/** The completed tone plays once at the `Completed NIBP Volume` (B8-NBP-029). */
export interface NibpDoneEffect {
  readonly kind: "done";
  /** `Completed NIBP Volume`, 0 to 10. */
  readonly volume: number;
}

/** What a step of the NIBP asks of the machine besides the new state. */
export type NibpEffect = NibpMeasuredEffect | NibpFailedEffect | NibpDoneEffect;

/** The result of a step: the new state, the failure that is still armed and the effects, in order. */
export interface NibpStep {
  readonly state: NibpState;
  /** The failure the instructor armed for the next measurement. */
  readonly armed: NibpFailureKind | undefined;
  readonly effects: readonly NibpEffect[];
}

/**
 * A step with another state.
 *
 * @param step - The step.
 * @param patch - The fields of the state to replace.
 * @returns The step.
 */
export function withState(step: NibpStep, patch: Partial<NibpState>): NibpStep {
  return { ...step, state: { ...step.state, ...patch } };
}

/**
 * A step with effects added after its own.
 *
 * @param step - The step.
 * @param effects - The effects, in order.
 * @returns The step.
 */
export function withEffects(step: NibpStep, ...effects: readonly NibpEffect[]): NibpStep {
  return { ...step, effects: [...step.effects, ...effects] };
}
