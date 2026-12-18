import { titleOf } from "../checklist/row-model.js";
import { entryLabel } from "../shell/entry-text.js";
import { formatter } from "./formatter-support.js";

import type { EntryFormatter, RowEntryType } from "./formatter-support.js";

/** The entries about the run, the manual record and the checklist. */
type RunRowType = Extract<
  RowEntryType,
  | "startRun"
  | "endRun"
  | "restartCycle"
  | "runPaused"
  | "runResumed"
  | "rhythmAnalysed"
  | "hemodynamicsChanged"
  | "endSession"
  | "recordEvent"
  | "selectChecklist"
  | "markCriterion"
>;

/** Formatters of the entries about the run, the record the instructor writes and the checklist (DB-04). */
export const RUN_FORMATTERS: Readonly<Record<RunRowType, EntryFormatter>> = {
  startRun: formatter("startRun", ({ t }) => t("controlPanel.debriefing.entry.startRun")),
  endRun: formatter("endRun", ({ t }) => t("controlPanel.debriefing.entry.endRun")),
  restartCycle: formatter("restartCycle", ({ t }) =>
    t("controlPanel.debriefing.entry.restartCycle"),
  ),
  runPaused: formatter("runPaused", ({ t }) => t("controlPanel.debriefing.entry.runPaused")),
  runResumed: formatter("runResumed", ({ t }) => t("controlPanel.debriefing.entry.runResumed")),
  rhythmAnalysed: formatter("rhythmAnalysed", ({ t }, entry) =>
    entry.payload.source === "device"
      ? t("controlPanel.debriefing.entry.rhythmAnalysedDevice")
      : t("controlPanel.debriefing.entry.rhythmAnalysedInstructor"),
  ),
  hemodynamicsChanged: formatter("hemodynamicsChanged", ({ t }, entry) =>
    entry.payload.value === "stable"
      ? t("controlPanel.debriefing.entry.hemodynamicsStable")
      : t("controlPanel.debriefing.entry.hemodynamicsUnstable"),
  ),
  endSession: formatter("endSession", ({ t }) => t("controlPanel.debriefing.entry.endSession")),
  recordEvent: formatter("recordEvent", ({ t, locale }, _entry, item) => {
    const text = entryLabel(t, item, { checklist: undefined, locale });
    return text.length === 0 ? t("controlPanel.debriefing.entry.recordEmpty") : text;
  }),
  selectChecklist: formatter("selectChecklist", ({ t, checklist: current, locale }, entry) => {
    const id = entry.payload.checklistId;
    if (id === null) {
      return t("controlPanel.debriefing.entry.selectNoChecklist");
    }
    const title = current?.id === id ? titleOf(current, locale) : id;
    return t("controlPanel.debriefing.entry.selectChecklist", { title });
  }),
  markCriterion: formatter("markCriterion", ({ t, checklist, locale }, entry, item) => {
    const params = { item: entryLabel(t, item, { checklist, locale }) };
    switch (entry.payload.mark) {
      case "met":
        return t("controlPanel.debriefing.entry.markMet", params);
      case "notMet":
        return t("controlPanel.debriefing.entry.markNotMet", params);
      case "clear":
        return t("controlPanel.debriefing.entry.markClear", params);
      default: {
        const unexpected: never = entry.payload.mark;
        return unexpected;
      }
    }
  }),
};
