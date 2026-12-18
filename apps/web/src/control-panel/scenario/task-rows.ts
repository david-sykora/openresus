import type { Translator } from "@openresus/i18n";
import type { ScenarioProgress, TaskProgress } from "@openresus/protocol";

/** Translates one key. */
type Translate = Translator["t"];

/** A task as its row shows it. */
export interface TaskRowModel {
  readonly id: TaskProgress["id"];
  readonly label: string;
  /** The yellow text under the label. */
  readonly note: string | undefined;
  readonly state: TaskProgress["state"];
  readonly auto: boolean;
  readonly late: boolean;
  /** The label with the state in words. */
  readonly accessibleName: string;
}

/** The tasks of the phase or of the extra categories with their counts. */
export interface TaskGroupModel {
  readonly met: number;
  readonly total: number;
  readonly rows: readonly TaskRowModel[];
}

/** A group of extra tasks: its caption and its rows. */
export interface ExtraCategoryModel {
  readonly id: string;
  readonly title: string;
  readonly rows: readonly TaskRowModel[];
}

function accessibleNameOf(t: Translate, task: TaskProgress): string {
  switch (task.state) {
    case "met":
      return t("controlPanel.scenario.card.taskMet", { label: task.label });
    case "notMet":
      return t("controlPanel.scenario.card.taskNotMet", { label: task.label });
    case "notDone":
      return t("controlPanel.scenario.card.taskNotDone", { label: task.label });
    default: {
      const unexpected: never = task.state;
      return unexpected;
    }
  }
}

/**
 * The row of one task.
 *
 * @param t - The page translator.
 * @param task - The task of `scenario:progress`.
 */
export function taskRowOf(t: Translate, task: TaskProgress): TaskRowModel {
  return {
    id: task.id,
    label: task.label,
    note: task.note,
    state: task.state,
    auto: task.auto,
    late: task.late,
    accessibleName: accessibleNameOf(t, task),
  };
}

/**
 * The tasks of the current phase with the count of the met ones.
 *
 * @param t - The page translator.
 * @param tasks - `current.tasks`.
 */
export function taskGroupOf(t: Translate, tasks: readonly TaskProgress[]): TaskGroupModel {
  return {
    met: tasks.filter((task) => task.state === "met").length,
    total: tasks.length,
    rows: tasks.map((task) => taskRowOf(t, task)),
  };
}

/** The extra tasks as one count and the rows per category. */
export interface ExtraTasksModel extends TaskGroupModel {
  readonly categories: readonly ExtraCategoryModel[];
}

/**
 * The extra tasks outside the phases.
 *
 * @param t - The page translator.
 * @param categories - `extraCategories`.
 */
export function extraTasksOf(
  t: Translate,
  categories: ScenarioProgress["extraCategories"],
): ExtraTasksModel {
  const all = categories.flatMap((category) => category.tasks);
  const counted = taskGroupOf(t, all);
  return {
    met: counted.met,
    total: counted.total,
    rows: counted.rows,
    categories: categories.map((category) => ({
      id: category.id,
      title: category.title,
      rows: category.tasks.map((task) => taskRowOf(t, task)),
    })),
  };
}

/**
 * What a tap on a task row sends: a task that is met or not met is cleared, any other is
 * marked met "now".
 *
 * @param state - The state of the task now.
 */
export function nextMark(state: TaskProgress["state"]): "met" | "clear" {
  return state === "notDone" ? "met" : "clear";
}
