import { formatter, nibpFailureText, presetLabel, rhythmLabel } from "./formatter-support.js";

import type { EntryFormatter, FormatContext, RowEntryType } from "./formatter-support.js";

/** The instructor commands that change the patient, the next analysis or the next NIBP. */
type CommandRowType = Extract<
  RowEntryType,
  | "setRhythm"
  | "setVitals"
  | "applyPreset"
  | "setAttachment"
  | "setFlags"
  | "setNextAnalysisOverride"
  | "setNextNibpFailure"
  | "failNibpNow"
>;

/** The names of the attachments of the patient, by the key of the payload. */
function attachmentName(context: FormatContext, attachment: string): string {
  const { t } = context;
  switch (attachment) {
    case "pads":
      return t("controlPanel.debriefing.attachment.pads");
    case "spo2Probe":
      return t("controlPanel.debriefing.attachment.spo2Probe");
    case "nibpCuff":
      return t("controlPanel.debriefing.attachment.nibpCuff");
    case "co2Line":
      return t("controlPanel.debriefing.attachment.co2Line");
    case "tempProbe":
      return t("controlPanel.debriefing.attachment.tempProbe");
    default:
      return attachment;
  }
}

/** Formatters of the instructor commands about the patient, scenarios and analysis (DB-04). */
export const COMMAND_FORMATTERS: Readonly<Record<CommandRowType, EntryFormatter>> = {
  setRhythm: formatter("setRhythm", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.setRhythm", {
      rhythm: rhythmLabel(t, entry.payload.rhythmId),
    }),
  ),
  setVitals: formatter("setVitals", ({ t }) => t("controlPanel.debriefing.entry.setVitals")),
  applyPreset: formatter("applyPreset", ({ t }, entry) => {
    const { presetId, vitalsOnly } = entry.payload;
    if (vitalsOnly === true && presetId === "normal") {
      return t("controlPanel.debriefing.entry.presetStable");
    }
    if (vitalsOnly === true && presetId === "rosc") {
      return t("controlPanel.debriefing.entry.presetUnstable");
    }
    return t("controlPanel.debriefing.entry.applyPreset", { preset: presetLabel(t, presetId) });
  }),
  setAttachment: formatter("setAttachment", (context, entry) => {
    const { t } = context;
    if (entry.payload.attachment === "ecgLeads") {
      return t("controlPanel.debriefing.entry.ecgLeads");
    }
    const attachment = attachmentName(context, entry.payload.attachment);
    return entry.payload.value
      ? t("controlPanel.debriefing.entry.attachmentOn", { attachment })
      : t("controlPanel.debriefing.entry.attachmentOff", { attachment });
  }),
  setFlags: formatter("setFlags", ({ t }, entry) => {
    const { cprInProgress, forceMeasurable } = entry.payload.flags;
    if (cprInProgress !== undefined) {
      return cprInProgress
        ? t("controlPanel.debriefing.entry.cprOn")
        : t("controlPanel.debriefing.entry.cprOff");
    }
    if (forceMeasurable === undefined) {
      return t("controlPanel.debriefing.entry.flagsChanged");
    }
    return forceMeasurable
      ? t("controlPanel.debriefing.entry.forceMeasurableOn")
      : t("controlPanel.debriefing.entry.forceMeasurableOff");
  }),
  setNextNibpFailure: formatter("setNextNibpFailure", ({ t }, entry) =>
    entry.payload.kind === null
      ? t("controlPanel.debriefing.entry.setNextNibpFailureCleared")
      : t("controlPanel.debriefing.entry.setNextNibpFailure", {
          kind: nibpFailureText(t, entry.payload.kind),
        }),
  ),
  failNibpNow: formatter("failNibpNow", ({ t }, entry) =>
    t("controlPanel.debriefing.entry.failNibpNow", {
      kind: nibpFailureText(t, entry.payload.kind),
    }),
  ),
  setNextAnalysisOverride: formatter("setNextAnalysisOverride", ({ t }, entry) => {
    switch (entry.payload.decision) {
      case "shock":
        return t("controlPanel.debriefing.entry.overrideShock");
      case "noShock":
        return t("controlPanel.debriefing.entry.overrideNoShock");
      case "auto":
        return t("controlPanel.debriefing.entry.overrideAuto");
      default: {
        const unexpected: never = entry.payload.decision;
        return unexpected;
      }
    }
  }),
};
