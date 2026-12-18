import { formatter } from "./formatter-support.js";

import type { EntryFormatter, RowEntryType } from "./formatter-support.js";

/** The entry types about the pacing response of the patient. */
type PacingResponseRowType = Extract<RowEntryType, "setPacingResponse">;

/**
 * Formatters of the entry about the pacing response (PM-06, DB-04): the fields that were sent, in
 * the order threshold, mechanical capture, blood pressure, SpO2.
 */
export const PACING_RESPONSE_FORMATTERS: Readonly<Record<PacingResponseRowType, EntryFormatter>> = {
  setPacingResponse: formatter("setPacingResponse", ({ t }, entry) => {
    const { captureThresholdMa, mechanicalCapture, pacedVitals } = entry.payload;
    const changes: string[] = [];
    if (captureThresholdMa !== undefined) {
      changes.push(
        t("controlPanel.debriefing.entry.pacingResponseThreshold", { value: captureThresholdMa }),
      );
    }
    if (mechanicalCapture !== undefined) {
      changes.push(
        mechanicalCapture
          ? t("controlPanel.debriefing.entry.pacingResponseMechanicalOn")
          : t("controlPanel.debriefing.entry.pacingResponseMechanicalOff"),
      );
    }
    if (pacedVitals !== undefined) {
      changes.push(
        t("controlPanel.debriefing.entry.pacingResponseBloodPressure", {
          systolic: pacedVitals.systolic,
          diastolic: pacedVitals.diastolic,
        }),
        t("controlPanel.debriefing.entry.pacingResponseSpo2", { value: pacedVitals.spo2 }),
      );
    }
    return t("controlPanel.debriefing.entry.setPacingResponse", { changes: changes.join(", ") });
  }),
};
