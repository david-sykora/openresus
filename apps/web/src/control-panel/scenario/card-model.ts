import type { Translator } from "@openresus/i18n";
import type { RunState, ScenarioProgress } from "@openresus/protocol";

import { boxOf } from "./box-model.js";
import { liveScenarioMs } from "./scenario-time.js";
import { extraTasksOf, taskGroupOf } from "./task-rows.js";
import { transitionRowsOf } from "./transition-rows.js";

import type { BoxModel } from "./box-model.js";
import type { ExtraTasksModel, TaskGroupModel } from "./task-rows.js";
import type { TransitionRowModel } from "./transition-rows.js";

/** Translates one key. */
type Translate = Translator["t"];

/** The closing block of a phase without transitions. */
export interface EndModel {
  readonly kind: "finished" | "branchEnd";
  readonly text: string;
}

/** Everything the tasks panel and the bar under the strip show, for one scenario time. */
export interface CardModel {
  /** The tasks of the phase; `undefined` after the scenario ended. */
  readonly tasks: TaskGroupModel | undefined;
  readonly box: BoxModel | undefined;
  readonly end: EndModel | undefined;
  readonly transitions: readonly TransitionRowModel[];
  /** The extra tasks; `undefined` when the scenario has none. */
  readonly extra: ExtraTasksModel | undefined;
}

/**
 * Whether the instructor ended the scenario (`stopped`): the card then shows only the extra tasks.
 * A scenario that reached its last phase is `ended` too, but it has an `endText`, and the card
 * keeps the phase and shows the end block until "End scenario" is pressed.
 */
export function isStopped(view: ScenarioProgress): boolean {
  return view.status === "ended" && view.endText === null;
}

function endOf(t: Translate, view: ScenarioProgress): EndModel | undefined {
  if (view.endText === null) {
    return undefined;
  }
  return view.endText === "branchEnd"
    ? { kind: "branchEnd", text: t("controlPanel.scenario.card.endBranch") }
    : { kind: "finished", text: t("controlPanel.scenario.card.endFinished") };
}

/**
 * The model of the card at a session time. The countdowns and the elapsed shares are worked out from
 * the scenario time now, not from the time the view was sent.
 *
 * @param t - The page translator.
 * @param view - `scenario:progress`.
 * @param run - `session:state.run`, for the clock and the pause.
 * @param nowMs - The session time now.
 */
export function cardModelOf(
  t: Translate,
  view: ScenarioProgress,
  run: RunState | undefined,
  nowMs: number,
): CardModel {
  const liveMs = liveScenarioMs(run, nowMs);
  const ended = isStopped(view);
  const extra =
    view.extraCategories.length === 0 ? undefined : extraTasksOf(t, view.extraCategories);
  return {
    tasks: ended ? undefined : taskGroupOf(t, view.current.tasks),
    box: ended ? undefined : boxOf(t, view, liveMs),
    end: endOf(t, view),
    transitions: ended ? [] : transitionRowsOf(t, view, liveMs),
    extra,
  };
}
