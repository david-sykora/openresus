import { unchanged } from "./ecg12-preview.js";

import type { Ecg12State } from "./ecg12-model.js";
import type { Ecg12Input, Ecg12Step } from "./ecg12-step-types.js";

/**
 * DG17: at the end of the analysis the device makes the record, sends the action and shows the
 * measured state (C3-L12-032, C3-L12-035, C3-L12-043).
 *
 * @param state - The state of the region.
 * @param input - The clock time and the source of the record id.
 * @returns The step; the timer of another state changes nothing.
 */
export function finishAnalysis(state: Ecg12State, input: Ecg12Input): Ecg12Step {
  const { result } = state;
  if (state.phase !== "analysing" || result === undefined) {
    return unchanged(state);
  }
  const reportId = input.newReportId();
  return {
    state: { ...state, phase: "measured", reportId },
    effects: [
      {
        kind: "record",
        reportId,
        at: input.nowMs,
        ageYears: result.ageYears,
        ageDefaulted: result.ageDefaulted,
        sex: result.sex,
        sexDefaulted: result.sexDefaulted,
      },
    ],
  };
}

/**
 * DG18: `Print` asks the host to open the shared 12-lead view with this record; the device stays
 * in the measured state (C3-L12-040).
 *
 * @param state - The state of the region, `measured`.
 * @returns The step.
 */
export function printRecord(state: Ecg12State): Ecg12Step {
  return state.reportId === undefined
    ? unchanged(state)
    : { state, effects: [{ kind: "openView", reportId: state.reportId }] };
}

/**
 * DG19: `Config.` and the greyed `22-lead` show the Not Implemented notice and change nothing
 * (C3-L12-036); `Send` is `pressSend` of `ecg12-destination.ts` (DG28, DG29).
 *
 * @param state - The state of the region, `measured`.
 * @returns The step.
 */
export function showNotice(state: Ecg12State): Ecg12Step {
  return { state, effects: [{ kind: "notice" }] };
}
