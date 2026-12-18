import type { Translator } from "@openresus/i18n";
import type { InstructorCommand } from "@openresus/protocol";

import { refusalText } from "../scenario/refusal-text.js";

import type { CommandRefused } from "../client/instructor-session-client.js";

/** Translates one key. */
type Translate = Translator["t"];

/** The commands of the scenario, whose refusal has a reason of its own in the words of `refusal-text.ts` (MX-84). */
const SCENARIO_COMMANDS: ReadonlySet<InstructorCommand["type"]> = new Set([
  "selectScenario",
  "confirmTransition",
  "rejectTransition",
  "fireTransition",
  "goToPhase",
  "setTransitionMode",
  "endScenario",
  "setPatientFromPhase",
]);

/**
 * The words of the toast for a command that was not accepted (MX-84): "The training refused the
 * change." for every command; for a command of the scenario the reason of `refusal-text.ts`; and,
 * for a command that was not sent because the panel is not joined, the words of that case.
 *
 * @param t - The page translator.
 * @param command - The command.
 * @param outcome - Why it was not accepted.
 */
export function refusalToastText(
  t: Translate,
  command: InstructorCommand,
  outcome: CommandRefused,
): string {
  if (outcome.error === "unavailable" || SCENARIO_COMMANDS.has(command.type)) {
    return refusalText(t, outcome, command.type === "selectScenario" ? "select" : "other");
  }
  return t("controlPanel.shell.refusedCommand");
}
