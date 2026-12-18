import type { Translator } from "@openresus/i18n";
import type { PacingResponse } from "@openresus/protocol";

/**
 * The line of the Pacing row of the rhythm column, "Pacing · threshold 70 mA · mechanical capture
 * yes" (MX-32); just the title before the first snapshot.
 *
 * @param t - Translator.
 * @param response - `snapshot.pacingResponse`; `undefined` before the first snapshot.
 */
export function pacingSummary(t: Translator["t"], response: PacingResponse | undefined): string {
  if (response === undefined) {
    return t("controlPanel.patient.pacing.title");
  }
  return t("controlPanel.patient.pacing.summary", {
    threshold: response.captureThresholdMa,
    mechanical: response.mechanicalCapture
      ? t("controlPanel.patient.pacing.mechanicalYes")
      : t("controlPanel.patient.pacing.mechanicalNo"),
  });
}
