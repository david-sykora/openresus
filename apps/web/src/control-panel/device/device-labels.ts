import type { TranslationKey, Translator } from "@openresus/i18n";
import type { EcgLeadSet, ElectrodeId, SetupProfileSummary } from "@openresus/protocol";

import { profileLabel } from "../preparation/profile-names.js";
import { electrodeLabelOf, joinWithConjunction } from "./ecg-leads.js";

import type { BatterySelectLevel } from "./battery-levels.js";
import type { ElectrodeHint } from "./ecg-leads.js";

/** Translates one key. */
type Translate = Translator["t"];

const MODE_KEYS = [
  ["monitoring", "controlPanel.device.mode.monitoring"],
  ["pacer", "controlPanel.device.mode.pacer"],
  ["manual", "controlPanel.device.mode.manual"],
  ["aed", "controlPanel.device.mode.aed"],
  ["advisory", "controlPanel.device.mode.advisory"],
  ["archives", "controlPanel.device.mode.archives"],
] as const satisfies readonly (readonly [string, TranslationKey])[];

/**
 * Visible mode word for the status strip (DV-02).
 *
 * @param t - Translator.
 * @param mode - Status mode string.
 */
export function modeLabelOf(t: Translate, mode: string): string {
  const found = MODE_KEYS.find(([id]) => id === mode);
  return found === undefined ? mode : t(found[1]);
}

/**
 * Visible start-mode word (DV-02).
 *
 * @param t - Translator.
 * @param mode - Derived start mode.
 */
export function startModeLabelOf(t: Translate, mode: string): string {
  return modeLabelOf(t, mode);
}

/**
 * Profile display name from a list row or the raw id (DV-02).
 *
 * @param t - Translator.
 * @param summary - Listed profile, when known.
 * @param id - Profile id from status.
 */
export function statusProfileName(
  t: Translate,
  summary: SetupProfileSummary | undefined,
  id: string,
): string {
  return summary === undefined ? id : profileLabel(t, summary);
}

/**
 * Cable label for the ECG tile and dialog (DV-03).
 *
 * @param t - Translator.
 * @param set - Cable.
 */
export function cableLabelOf(t: Translate, set: EcgLeadSet): string {
  switch (set) {
    case "none":
      return t("controlPanel.device.cableNone");
    case "limb3":
      return t("controlPanel.device.cable3");
    case "limb5":
      return t("controlPanel.device.cable5");
    case "twelveLead":
      return t("controlPanel.device.cable12");
    default: {
      const unexpected: never = set;
      return unexpected;
    }
  }
}

/**
 * Battery select option label (DV-04). Without hints every level is a plain percentage (CC-05).
 *
 * @param t - Translator.
 * @param level - Listed level.
 * @param hints - Whether the model's texts carry hint words ("20 % · low").
 */
export function batteryLabelOf(t: Translate, level: BatterySelectLevel, hints = true): string {
  return !hints && level !== "absent"
    ? t("controlPanel.device.batteryPercent", { percent: level })
    : hintedBatteryLabel(t, level);
}

function hintedBatteryLabel(t: Translate, level: BatterySelectLevel): string {
  switch (level) {
    case "absent":
      return t("controlPanel.device.batteryAbsent");
    case 100:
      return t("controlPanel.device.battery100");
    case 84:
      return t("controlPanel.device.battery84");
    case 50:
      return t("controlPanel.device.battery50");
    case 20:
      return t("controlPanel.device.battery20");
    case 5:
      return t("controlPanel.device.battery5");
    case 0:
      return t("controlPanel.device.battery0");
    default: {
      const unexpected: never = level;
      return unexpected;
    }
  }
}

/**
 * Option label of the cable picker in the ECG dialog (EL-03).
 *
 * @param t - Translator.
 * @param set - Cable.
 */
export function cableOptionLabelOf(t: Translate, set: EcgLeadSet): string {
  switch (set) {
    case "none":
      return t("controlPanel.device.cableOptionNone");
    case "limb3":
      return t("controlPanel.device.cableOption3");
    case "limb5":
      return t("controlPanel.device.cableOption5");
    case "twelveLead":
      return t("controlPanel.device.cableOption12");
    default: {
      const unexpected: never = set;
      return unexpected;
    }
  }
}

/**
 * The second line of a cable card: how many electrodes the cable has, or that it is disconnected
 * (CR-21).
 *
 * @param t - Translator.
 * @param set - Cable.
 */
export function cableSubtitleOf(t: Translate, set: EcgLeadSet): string {
  switch (set) {
    case "none":
      return t("controlPanel.device.cableSubNone");
    case "limb3":
      return t("controlPanel.device.cableSub3");
    case "limb5":
      return t("controlPanel.device.cableSub5");
    case "twelveLead":
      return t("controlPanel.device.cableSub12");
    default: {
      const unexpected: never = set;
      return unexpected;
    }
  }
}

/**
 * Text of the hint line under the electrode grids (EL-07).
 *
 * @param t - Translator.
 * @param hint - What the hint says.
 * @param electrode - Electrode the hint is about, when there is one.
 */
export function electrodeHintTextOf(
  t: Translate,
  hint: ElectrodeHint,
  electrode: ElectrodeId | undefined,
): string {
  switch (hint.kind) {
    case "default":
      return t("controlPanel.device.hintDefault");
    case "reference":
      return t("controlPanel.device.hintReference");
    case "chest":
      return t("controlPanel.device.hintChest");
    case "limb":
      return t("controlPanel.device.hintLimb", {
        label: electrode === undefined ? "" : electrodeLabelOf(electrode),
        list: joinWithConjunction(hint.leads, t("controlPanel.device.and")),
      });
    default: {
      const unexpected: never = hint.kind;
      return unexpected;
    }
  }
}
