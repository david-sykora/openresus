import { createSignal } from "solid-js";

import type { InstructorCommand, PhaseProgress, ScenarioProgress } from "@openresus/protocol";

import { useTranslator } from "../../i18n/translator-context.js";
import { cardActionsOf } from "./card-actions.js";
import { createScenarioCommands } from "./use-scenario-commands.js";

import type { InstructorSessionClient } from "../client/instructor-session-client.js";
import type { BoxActions } from "./card-actions.js";
import type { PhaseCardModel } from "./phase-cards-model.js";
import type { ScenarioCommands } from "./use-scenario-commands.js";
import type { Accessor } from "solid-js";

/** What {@link createStripControls} reads. */
export interface StripControlsInput {
  readonly client: InstructorSessionClient;
  /** The panel is joined to the session. */
  readonly enabled: Accessor<boolean>;
}

/** The commands behind the phase strip and the bar under it, and the question before a jump (MX-14, MX-17). */
export interface StripControls {
  readonly commands: ScenarioCommands;
  /** "Cancel", "Now", "Reject", "Confirm". */
  readonly actions: BoxActions;
  /** The card the instructor tapped and has not yet confirmed. */
  readonly jumping: Accessor<PhaseCardModel | undefined>;
  readonly askJump: (card: PhaseCardModel) => void;
  readonly cancelJump: () => void;
  readonly confirmJump: () => void;
  /** "Set from the phase". */
  readonly reapply: () => void;
  /** The buttons are greyed: not joined, or an answer is awaited. */
  readonly disabled: Accessor<boolean>;
  /** The last refusal in words, or that the panel is offline; for the live region. */
  readonly message: Accessor<string>;
}

/**
 * The command a confirmed jump to a phase sends: `fireTransition` with the index of a listed
 * transition of the current phase that leads to the target, else `goToPhase`.
 *
 * @param view - `scenario:progress`.
 * @param phaseId - The phase to go to.
 */
export function jumpCommandOf(
  view: ScenarioProgress,
  phaseId: PhaseProgress["id"],
): InstructorCommand {
  const listed = view.current.transitions.find((transition) => transition.toPhaseId === phaseId);
  return listed === undefined
    ? { type: "goToPhase", phaseId }
    : { type: "fireTransition", transitionIndex: listed.index };
}

/**
 * The commands of the strip. One command is in flight at a time (MX-17); a jump is asked first and
 * the others are sent at once.
 *
 * @param input - The client and whether the panel is joined.
 */
export function createStripControls(input: StripControlsInput): StripControls {
  const { t } = useTranslator();
  const commands = createScenarioCommands(input.client);
  const [jumping, setJumping] = createSignal<PhaseCardModel | undefined>(undefined);
  return {
    commands,
    actions: cardActionsOf(commands),
    jumping,
    askJump: setJumping,
    cancelJump: (): void => {
      setJumping(undefined);
    },
    confirmJump: (): void => {
      const card = jumping();
      const view = input.client.scenarioProgress();
      setJumping(undefined);
      if (card !== undefined && view !== undefined) {
        void commands.send(jumpCommandOf(view, card.id));
      }
    },
    reapply: (): void => {
      void commands.send({ type: "setPatientFromPhase" });
    },
    disabled: () => !input.enabled() || commands.busy(),
    message: () => (input.enabled() ? commands.refusal() : t("controlPanel.scenario.card.offline")),
  };
}
