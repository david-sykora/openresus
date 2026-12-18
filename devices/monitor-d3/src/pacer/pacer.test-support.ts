import { monitorD3FactoryProfile } from "@openresus/protocol";

import { freshPacer } from "./pacer-model.js";
import { startPacing } from "./pacer-step.js";

import type { PacerConditions, PacerState } from "./pacer-model.js";
import type { PacerInput } from "./pacer-pulses.js";

/** Every start condition met: the pads cable plugged in, the pads on, a valid cable ECG. */
export const READY: PacerConditions = { cable: true, pads: true, ecgValid: true };

/** The input of a step at a clock time, without capture. */
export function inputAt(nowMs: number, captured = false): PacerInput {
  return { nowMs, captured };
}

/** The pacer of an entry with the factory profile (Demand Mode, 70 ppm, 30 mA, step 5) and the conditions met unless a test says otherwise. */
export function stoppedPacer(
  overrides: Partial<PacerState> = {},
  conditions: PacerConditions = READY,
): PacerState {
  return { ...freshPacer(monitorD3FactoryProfile.pacer, conditions), ...overrides };
}

/** A pacer that runs since a clock time: started with `Start Pacing` under the conditions of the state. */
export function runningPacer(
  startMs = 0,
  overrides: Partial<PacerState> = {},
  conditions: PacerConditions = READY,
): PacerState {
  return startPacing(stoppedPacer(overrides, conditions), inputAt(startMs)).state;
}
