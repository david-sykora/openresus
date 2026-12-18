import type { Translator } from "@openresus/i18n";

import {
  CHANGE_TIME_OPTIONS_MS,
  changeTimeMinutes,
  changeTimeSeconds,
  isPresetChangeTime,
} from "./change-time.js";

import type { SelectOption } from "../../ui/Select.js";
import type { ChangeTimeMs } from "./change-time.js";

type Translate = Translator["t"];

/** The value of the option "Custom…", which opens the dialog (MD-05, MX-39). */
export const CUSTOM_CHANGE_TIME_VALUE = "custom";

/** The value of the option that shows the custom change time in force, "3:30 ✎" (MX-39). */
export const CURRENT_CUSTOM_VALUE = "current";

function labelFor(t: Translate, ms: number): string {
  switch (ms) {
    case 0:
      return t("controlPanel.patient.changeImmediate");
    case 30_000:
      return t("controlPanel.patient.change30s");
    case 60_000:
      return t("controlPanel.patient.change1min");
    case 120_000:
      return t("controlPanel.patient.change2min");
    default:
      return String(ms);
  }
}

/**
 * The value shown for the custom change time in force: "5 min ✎", or "1:30 ✎" when there are seconds (MD-05).
 */
export function customChangeTimeText(t: Translate, ms: ChangeTimeMs): string {
  const minutes = String(changeTimeMinutes(ms));
  const seconds = changeTimeSeconds(ms);
  if (seconds === 0) {
    return t("controlPanel.patient.changeCustomMinutes", { minutes });
  }
  return t("controlPanel.patient.changeCustomClock", {
    minutes,
    seconds: String(seconds).padStart(2, "0"),
  });
}

/** The option that is selected for a change time: a preset's value, or the custom time in force (MX-39). */
export function selectedChangeTimeValue(ms: ChangeTimeMs): string {
  return isPresetChangeTime(ms) ? String(ms) : CURRENT_CUSTOM_VALUE;
}

/**
 * The options of the select "Change over": the four presets ("Immediate", "30 s", "1 min", "2
 * min"), the custom time in force as "3:30 ✎" while there is one, and "Custom…", which opens the
 * dialog (MX-39, MD-05).
 *
 * @param t - Translator.
 * @param current - The change time in force.
 */
export function changeTimeOptions(t: Translate, current: ChangeTimeMs): readonly SelectOption[] {
  const presets = CHANGE_TIME_OPTIONS_MS.map((ms) => ({
    value: String(ms),
    label: labelFor(t, ms),
  }));
  const chosen: readonly SelectOption[] = isPresetChangeTime(current)
    ? []
    : [{ value: CURRENT_CUSTOM_VALUE, label: customChangeTimeText(t, current) }];
  const custom: SelectOption = {
    value: CUSTOM_CHANGE_TIME_VALUE,
    label: t("controlPanel.patient.changeCustom"),
  };
  return [...presets, ...chosen, custom];
}
