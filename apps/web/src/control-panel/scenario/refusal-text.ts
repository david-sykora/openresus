import type { Translator } from "@openresus/i18n";
import { ScenarioRefusalReasonSchema } from "@openresus/protocol";

import type { CommandRefused } from "../client/instructor-session-client.js";

/** Translates one key. */
type Translate = Translator["t"];

/** Where a command was sent from; `wrongPhase` of a selection means "the run has started". */
export type RefusalContext = "select" | "other";

function reasonText(
  t: Translate,
  reason: ReturnType<typeof ScenarioRefusalReasonSchema.parse>,
  context: RefusalContext,
): string {
  switch (reason) {
    case "noScenario":
      return t("controlPanel.scenario.refusal.noScenario");
    case "wrongPhase":
      return context === "select"
        ? t("controlPanel.scenario.refusal.selectWrongPhase")
        : t("controlPanel.scenario.refusal.wrongPhase");
    case "notPending":
      return t("controlPanel.scenario.refusal.notPending");
    case "unknownTransition":
      return t("controlPanel.scenario.refusal.unknownTransition");
    case "unknownPhase":
      return t("controlPanel.scenario.refusal.unknownPhase");
    case "scenarioEnded":
      return t("controlPanel.scenario.refusal.scenarioEnded");
    case "unsupportedMonitor":
      return t("controlPanel.scenario.refusal.unsupportedMonitor");
    default: {
      const unexpected: never = reason;
      return unexpected;
    }
  }
}

/**
 * The words for a refused scenario command. The server answers with an error code and, for
 * the scenario commands, the reason as the message (`protocol.md`, "Scenario").
 *
 * @param t - The page translator.
 * @param outcome - The refusal.
 * @param context - Whether the command was a selection.
 */
export function refusalText(
  t: Translate,
  outcome: CommandRefused,
  context: RefusalContext,
): string {
  if (outcome.error === "unavailable") {
    return t("controlPanel.scenario.refusal.unavailable");
  }
  const reason = ScenarioRefusalReasonSchema.safeParse(outcome.message);
  if (reason.success) {
    return reasonText(t, reason.data, context);
  }
  return outcome.error === "notFound"
    ? t("controlPanel.scenario.refusal.unknownScenario")
    : t("controlPanel.scenario.refusal.refused");
}
