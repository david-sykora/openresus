import type { Translator } from "@openresus/i18n";

import type { RhythmGroupId } from "./rhythm-groups.js";

/** Translates one key. */
type Translate = Translator["t"];

/** Display name of a rhythm group. */
export function groupLabel(t: Translate, group: RhythmGroupId): string {
  switch (group) {
    case "sinus":
      return t("controlPanel.patient.group.sinus");
    case "supraventricular":
      return t("controlPanel.patient.group.supraventricular");
    case "junctional":
      return t("controlPanel.patient.group.junctional");
    case "ventricular":
      return t("controlPanel.patient.group.ventricular");
    case "ventricularFibrillation":
      return t("controlPanel.patient.group.ventricularFibrillation");
    case "conductionBlocks":
      return t("controlPanel.patient.group.conductionBlocks");
    case "withoutOutput":
      return t("controlPanel.patient.group.withoutOutput");
    default: {
      const unexpected: never = group;
      return unexpected;
    }
  }
}
