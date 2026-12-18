import { ReportIdSchema } from "@openresus/protocol";

import { FRESH_ECG12 } from "./ecg12-model.js";

import type { Ecg12Phase, Ecg12State } from "./ecg12-model.js";
import type { Ecg12Input } from "./ecg12-step-types.js";

/** The id the test input draws. */
export const REPORT_ID = ReportIdSchema.parse("0f8fad5b-d9cb-469f-a165-70867728950e");

/** An input of a step at a clock time; the pacer is inactive. */
export function inputAt(nowMs: number, pacerActive = false): Ecg12Input {
  return {
    nowMs,
    pacerActive,
    newReportId: () => REPORT_ID,
    destinations: [],
    defaultDestination: null,
    transmissionRunning: false,
  };
}

/** The state in a phase, with the values of the context a test needs. */
export function stateIn(phase: Ecg12Phase, patch: Partial<Ecg12State> = {}): Ecg12State {
  return { ...FRESH_ECG12, phase, ...patch };
}
