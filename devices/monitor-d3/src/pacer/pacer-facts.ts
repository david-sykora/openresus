import { canStartPacing } from "./pacer-conditions.js";

import type { PacerMode, PacerState } from "./pacer-model.js";

/**
 * What the input pipeline, the soft-key source and the pacer fields read of the pacer (D3-PAC-018
 * to D3-PAC-027): a pure view of the pacer state, so no part of them reads the state itself.
 */
export interface PacerFacts {
  readonly mode: PacerMode;
  readonly rate: number;
  readonly output: number;
  readonly outputStep: number;
  /** Pacing runs: `soft1` reads `Stop Pacing`, `soft2` `4:1`. */
  readonly running: boolean;
  /** `Start Pacing` is offered. */
  readonly canStart: boolean;
  /** `4:1` is held. */
  readonly held: boolean;
  /** `soft3` reads `Alarm Reset` (D3-PAC-026). */
  readonly alarmReset: boolean;
}

/**
 * The facts of the pacer.
 *
 * @param state - The pacer state.
 * @param alarmReset - `soft3` is offered `Alarm Reset` (`alarmResetOfferedIn`).
 * @returns The facts.
 */
export function pacerFactsOf(state: PacerState, alarmReset: boolean): PacerFacts {
  return {
    mode: state.mode,
    rate: state.rate,
    output: state.output,
    outputStep: state.outputStep,
    running: state.running,
    canStart: canStartPacing(state),
    held: state.held,
    alarmReset,
  };
}
