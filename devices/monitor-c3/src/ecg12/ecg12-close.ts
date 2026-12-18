import { unchanged } from "./ecg12-preview.js";

import type { Ecg12State } from "./ecg12-model.js";
import type { Ecg12Effect, Ecg12Step } from "./ecg12-step-types.js";

const STOP_TIMERS: readonly Ecg12Effect[] = [
  { kind: "timer", name: "ecg12Ready", delayMs: undefined },
  { kind: "timer", name: "ecg12Analysis", delayMs: undefined },
];

/**
 * The 12-lead ECG closes: the timers stop, the monitoring view returns and the saved window and the
 * unfinished measurement are discarded; the values the user left stay for the next 12-lead ECG of the
 * mission (DG10, DG21, DG22, C3-L12-024, C3-L12-033, C3-L12-038).
 */
function closed(state: Ecg12State, effects: readonly Ecg12Effect[]): Ecg12Step {
  return {
    state: {
      ...state,
      phase: "closed",
      previewStartMs: undefined,
      windowStartMs: undefined,
      dialogRow: "sex",
      sex: undefined,
      age: undefined,
      result: undefined,
      reportId: undefined,
      destRow: 0,
      destTop: 0,
    },
    effects: [...STOP_TIMERS, ...effects],
  };
}

/**
 * DG10, DG21, DG22: `Cancel`, a short press of Monitor or Home and Back close the 12-lead ECG; a record
 * exists only if the measured state was reached.
 *
 * @param state - The state of the region.
 * @returns The step; a closed region changes nothing.
 */
export function closeEcg12(state: Ecg12State): Ecg12Step {
  return state.phase === "closed" ? unchanged(state) : closed(state, []);
}

/**
 * DG23: AED, Analyse, Manual, Charge and Pacer close the 12-lead ECG as DG22 and then act as in
 * monitoring mode, so the key is raised again (C3-L12-046).
 *
 * @param state - The state of the region.
 * @returns The step.
 */
export function closeAndReraise(state: Ecg12State): Ecg12Step {
  return state.phase === "closed" ? unchanged(state) : closed(state, [{ kind: "reraise" }]);
}

/**
 * DG25: the pacer became active while the 12-lead ECG is open: it closes as `Cancel` and the refusal is
 * shown (C3-L12-051, OQ-834).
 *
 * @param state - The state of the region.
 * @returns The step; a closed region changes nothing.
 */
export function closeForPacer(state: Ecg12State): Ecg12Step {
  return state.phase === "closed" ? unchanged(state) : closed(state, [{ kind: "refusal" }]);
}
