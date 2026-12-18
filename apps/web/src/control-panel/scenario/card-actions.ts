import { nextMark } from "./task-rows.js";

import type { BoxModel } from "./box-model.js";
import type { TaskRowModel } from "./task-rows.js";
import type { ScenarioCommands } from "./use-scenario-commands.js";

/** What the buttons of the pending or proposed transition do. */
export interface BoxActions {
  /** "Now": fires the pending transition at once. */
  readonly now: (box: BoxModel) => void;
  /** "Cancel" and "Reject": drops the pending transition or the proposal. */
  readonly reject: () => void;
  /** "Confirm": confirms the proposal. */
  readonly confirm: () => void;
}

/** What the controls of the card do. */
export interface CardActions extends BoxActions {
  /** A tap on a task row. */
  readonly mark: (row: TaskRowModel) => void;
  /** A tap on a transition row. */
  readonly fire: (transitionIndex: number) => void;
  /** "End scenario". */
  readonly end: () => void;
}

/**
 * The commands behind the controls of the card and of the strip. Each sends one command; the
 * answer comes back through `commands.refusal`.
 *
 * @param commands - The sender of the view.
 */
export function cardActionsOf(commands: ScenarioCommands): CardActions {
  return {
    mark: (row): void => {
      void commands.send({ type: "markCriterion", criterionId: row.id, mark: nextMark(row.state) });
    },
    fire: (transitionIndex): void => {
      void commands.send({ type: "fireTransition", transitionIndex });
    },
    now: (box): void => {
      void commands.send({ type: "fireTransition", transitionIndex: box.transitionIndex });
    },
    reject: (): void => {
      void commands.send({ type: "rejectTransition" });
    },
    confirm: (): void => {
      void commands.send({ type: "confirmTransition" });
    },
    end: (): void => {
      void commands.send({ type: "endScenario" });
    },
  };
}
