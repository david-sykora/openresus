import type { Translator } from "@openresus/i18n";

import type { DiscardReason } from "./draft-model.js";

/**
 * The text of the notice that says why the drafts were discarded (MX-57): "Unsent changes
 * discarded: the phase changed." / "…the rhythm changed." / "…the run ended."
 *
 * @param t - The translator of the page.
 * @param reason - Why the drafts were discarded.
 */
export function discardNotice(t: Translator["t"], reason: DiscardReason): string {
  switch (reason) {
    case "phase":
      return t("controlPanel.patient.draftsDiscarded.phase");
    case "rhythm":
      return t("controlPanel.patient.draftsDiscarded.rhythm");
    case "ended":
      return t("controlPanel.patient.draftsDiscarded.ended");
    default: {
      const unexpected: never = reason;
      return unexpected;
    }
  }
}
