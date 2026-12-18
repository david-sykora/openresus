import { createSignal } from "solid-js";

import { useTranslator } from "../../i18n/translator-context.js";
import { cardActionsOf } from "./card-actions.js";
import { createScenarioCommands } from "./use-scenario-commands.js";

import type { ChecklistState } from "../checklist/use-checklist.js";
import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { CardActions } from "./card-actions.js";
import type { ScenarioCommands } from "./use-scenario-commands.js";
import type { Accessor } from "solid-js";

/** What {@link createViewControls} reads. */
export interface ViewControlsInput {
  readonly client: InstructorSessionClient;
  readonly state: ChecklistState;
  /** The panel is joined to the session. */
  readonly enabled: Accessor<boolean>;
}

/** The commands of the tasks panel and the question it asks before it ends the scenario (SV-02). */
export interface ViewControls {
  readonly commands: ScenarioCommands;
  readonly actions: CardActions;
  /** The question "End the scenario?" is open. */
  readonly ending: Accessor<boolean>;
  readonly askEnd: () => void;
  readonly cancelEnd: () => void;
  readonly confirmEnd: () => void;
  /** The buttons are greyed: not joined, or an answer is awaited. */
  readonly disabled: Accessor<boolean>;
  /** The words under the header: the last refusal, or that the panel is offline. */
  readonly message: Accessor<string>;
}

/** The first of two texts that is not empty. */
function firstText(first: string, second: string): string {
  return first === "" ? second : first;
}

/**
 * The commands behind the controls of the tasks panel. The end of the scenario is asked first;
 * the others are sent at once (the jump to a phase is the strip's, MX-14). One command is in flight at a time.
 *
 * @param input - The client, the checklist state and whether the panel is joined.
 */
export function createViewControls(input: ViewControlsInput): ViewControls {
  const { t } = useTranslator();
  const commands = createScenarioCommands(input.client);
  const [ending, setEnding] = createSignal(false);
  return {
    commands,
    actions: cardActionsOf(commands),
    ending,
    askEnd: (): void => {
      setEnding(true);
    },
    cancelEnd: (): void => {
      setEnding(false);
    },
    confirmEnd: (): void => {
      setEnding(false);
      void commands.send({ type: "endScenario" });
    },
    disabled: () => !input.enabled() || commands.busy(),
    message: () =>
      input.enabled()
        ? firstText(commands.refusal(), input.state.refusal())
        : t("controlPanel.scenario.card.offline"),
  };
}
