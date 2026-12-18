import { resolveLocalizedText } from "@openresus/protocol";
import type { PhaseEntryCause, TransitionDismissCause } from "@openresus/protocol";

import { formatter } from "./formatter-support.js";

import type { Translate, EntryFormatter, RowEntryType } from "./formatter-support.js";

/** The entries the scenario engine writes and the import of a scenario (SI-13). */
type ScenarioRowType = Extract<
  RowEntryType,
  | "scenarioImported"
  | "scenarioSelected"
  | "scenarioPhaseEntered"
  | "scenarioTransitionProposed"
  | "scenarioTransitionDismissed"
  | "scenarioModeChanged"
  | "scenarioPatientOverridden"
  | "scenarioPatientReapplied"
  | "scenarioEnded"
>;

/** The words for a phase that was entered by something other than the start. */
function causeText(t: Translate, cause: Exclude<PhaseEntryCause, "start">): string {
  switch (cause) {
    case "auto":
      return t("controlPanel.debriefing.entry.scenarioCauseAuto");
    case "confirmed":
      return t("controlPanel.debriefing.entry.scenarioCauseConfirmed");
    case "forced":
      return t("controlPanel.debriefing.entry.scenarioCauseForced");
    case "jump":
      return t("controlPanel.debriefing.entry.scenarioCauseJump");
    default: {
      const unexpected: never = cause;
      return unexpected;
    }
  }
}

function dismissedText(t: Translate, cause: TransitionDismissCause): string {
  switch (cause) {
    case "cancelled":
      return t("controlPanel.debriefing.entry.scenarioTransitionCancelled");
    case "rejected":
      return t("controlPanel.debriefing.entry.scenarioTransitionRejected");
    case "replaced":
      return t("controlPanel.debriefing.entry.scenarioTransitionReplaced");
    default: {
      const unexpected: never = cause;
      return unexpected;
    }
  }
}

/**
 * Formatters of the entries of the scenario engine (DB-04). The scenario and the phases are named
 * by the titles the server wrote into the entries, else by their ids (a record of an older
 * server).
 */
export const SCENARIO_FORMATTERS: Readonly<Record<ScenarioRowType, EntryFormatter>> = {
  scenarioImported: formatter("scenarioImported", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.scenarioImported", { file: entry.payload.fileName }),
  ),
  scenarioSelected: formatter("scenarioSelected", ({ t, locale }, entry) =>
    t("controlPanel.debriefing.entry.scenarioSelected", {
      scenario:
        entry.payload.title === undefined
          ? entry.payload.scenarioId
          : resolveLocalizedText(entry.payload.title, locale),
    }),
  ),
  scenarioPhaseEntered: formatter("scenarioPhaseEntered", ({ t, locale }, entry) => {
    const { cause, toPhaseId, toTitle } = entry.payload;
    const phase = toTitle === undefined ? toPhaseId : resolveLocalizedText(toTitle, locale);
    return cause === "start"
      ? t("controlPanel.debriefing.entry.scenarioPhaseStart", { phase })
      : t("controlPanel.debriefing.entry.scenarioPhaseEntered", {
          phase,
          cause: causeText(t, cause),
        });
  }),
  scenarioTransitionProposed: formatter("scenarioTransitionProposed", ({ t, locale }, entry) => {
    const reason = resolveLocalizedText(entry.payload.reason, locale);
    return entry.payload.mode === "ask"
      ? t("controlPanel.debriefing.entry.scenarioTransitionProposed", { reason })
      : t("controlPanel.debriefing.entry.scenarioTransitionPending", { reason });
  }),
  scenarioTransitionDismissed: formatter("scenarioTransitionDismissed", ({ t }, entry) =>
    dismissedText(t, entry.payload.cause),
  ),
  scenarioModeChanged: formatter("scenarioModeChanged", ({ t }, entry) =>
    entry.payload.mode === "auto"
      ? t("controlPanel.debriefing.entry.scenarioModeAuto")
      : t("controlPanel.debriefing.entry.scenarioModeAsk"),
  ),
  scenarioPatientOverridden: formatter("scenarioPatientOverridden", ({ t }) =>
    t("controlPanel.debriefing.entry.scenarioPatientOverridden"),
  ),
  scenarioPatientReapplied: formatter("scenarioPatientReapplied", ({ t }) =>
    t("controlPanel.debriefing.entry.scenarioPatientReapplied"),
  ),
  scenarioEnded: formatter("scenarioEnded", ({ t }, entry) =>
    entry.payload.cause === "finished"
      ? t("controlPanel.debriefing.entry.scenarioEndedFinished")
      : t("controlPanel.debriefing.entry.scenarioEndedStopped"),
  ),
};
