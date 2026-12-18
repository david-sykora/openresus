import type { Translator } from "@openresus/i18n";

import type { TaskGroupModel } from "./task-rows.js";

/** Translates one key. */
type Translate = Translator["t"];

/** What the button "Tasks m/n" at the start of the phase strip shows (MX-20). */
export interface TasksButtonModel {
  /** The word "Tasks". */
  readonly label: string;
  /** "1/4": the met and all tasks of the current phase; `undefined` after the scenario ended. */
  readonly counts: string | undefined;
  /** What a screen reader reads: "Tasks 1/4", or "Tasks" without numbers. */
  readonly name: string;
}

/**
 * The button of the tasks panel (MX-20): the met and all tasks of the current phase, or only the
 * word once the instructor ended the scenario (no tasks then). Pure.
 *
 * @param t - The page translator.
 * @param tasks - The tasks of the current phase; `undefined` after the scenario ended.
 */
export function tasksButtonOf(t: Translate, tasks: TaskGroupModel | undefined): TasksButtonModel {
  const label = t("controlPanel.scenario.tasks.label");
  if (tasks === undefined) {
    return { label, counts: undefined, name: label };
  }
  const counts = { met: tasks.met, total: tasks.total };
  return {
    label,
    counts: t("controlPanel.scenario.tasks.counts", counts),
    name: t("controlPanel.scenario.tasks.name", counts),
  };
}
