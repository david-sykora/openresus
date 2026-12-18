import type { Translator } from "@openresus/i18n";

import { refusalText } from "../scenario/refusal-text.js";

import type { CommandRefused } from "../client/command-outcome.js";

/**
 * The words for a refused import (SI-66): the words of `refusal-text.ts` for the refusals the
 * selection of a scenario has too (`wrongPhase` says that a scenario can be chosen before the run
 * starts, no connection says the panel is not connected); an ended training and a monitor that cannot
 * run the scenario have texts of their own. The server does not tell what a refused file needs, so
 * the monitor refusal names the connected models only.
 *
 * @param translator - The page translator.
 * @param refusal - What the route answered, or the local code `unavailable`.
 * @param models - The names of the connected models, joined by the list format of the language.
 */
export function importRefusalText(
  translator: Translator,
  refusal: CommandRefused,
  models: string,
): string {
  const { t } = translator;
  if (refusal.error === "sessionEnded") {
    return t("controlPanel.preparation.scenario.import.sessionEnded");
  }
  if (refusal.message === "unsupportedMonitor" && models !== "") {
    return t("controlPanel.preparation.scenario.import.unsupportedMonitor", { models });
  }
  return refusalText(t, refusal, "select");
}
