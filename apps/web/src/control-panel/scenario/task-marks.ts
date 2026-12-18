import type { Translator } from "@openresus/i18n";
import { resolveLocalizedText } from "@openresus/protocol";
import type { ScenarioProgress, TextLocale } from "@openresus/protocol";
import type {
  ScenarioDefinition,
  ScenarioPhase,
  ScenarioTransition,
} from "@openresus/scenario-engine/authoring";

/** Translates one key. */
type Translate = Translator["t"];

/**
 * The yellow notes of the tasks, by task id: what the team's action should change in the patient.
 * The progress carries them for the current phase only; the file has them for every phase.
 *
 * @param definition - The scenario file; `undefined` gives no notes.
 * @param locale - The language of the viewer.
 * @returns The notes of the tasks that have one, in that language.
 */
export function taskNotesOf(
  definition: ScenarioDefinition | undefined,
  locale: TextLocale,
): ReadonlyMap<string, string> {
  if (definition === undefined) {
    return new Map();
  }
  const tasks = [
    ...definition.phases.flatMap((phase) => phase.tasks),
    ...definition.extraTasks.flatMap((group) => group.tasks),
  ];
  return new Map(
    tasks.flatMap((task) =>
      task.note === undefined ? [] : [[task.id, resolveLocalizedText(task.note, locale)]],
    ),
  );
}

/** The ids of the tasks a `task` transition names: its own tasks (all of the phase, or the listed ones) and those it needs. */
function namedTasks(transition: ScenarioTransition, phase: ScenarioPhase): readonly string[] {
  if (transition.source !== "task") {
    return [];
  }
  const { tasks, needs } = transition.condition;
  const own = tasks === "all" ? phase.tasks.map((task) => task.id) : tasks;
  return [...own, ...(needs ?? [])];
}

/**
 * The tasks the transitions of the current phase wait for, by task id, with the text "condition of
 * the transition to <phase>" (SV-03). A `task` transition names its tasks or all tasks of the phase, and
 * the tasks it needs from any phase; the first transition that names a task gives the text.
 *
 * @param t - The page translator.
 * @param view - The view; the transitions of the current phase give the titles of the targets.
 * @param definition - The scenario file; `undefined` gives no marks.
 * @returns The marker text of each named task.
 */
export function transitionConditionsOf(
  t: Translate,
  view: ScenarioProgress,
  definition: ScenarioDefinition | undefined,
): ReadonlyMap<string, string> {
  const phase = definition?.phases.find((candidate) => candidate.id === view.current.id);
  const marks = new Map<string, string>();
  if (phase === undefined) {
    return marks;
  }
  for (const [index, transition] of phase.transitions.entries()) {
    const target = view.current.transitions.find((candidate) => candidate.index === index);
    const text = t("controlPanel.scenario.view.condition", {
      phase: target?.toTitle ?? transition.to,
    });
    for (const id of namedTasks(transition, phase)) {
      marks.set(id, marks.get(id) ?? text);
    }
  }
  return marks;
}
