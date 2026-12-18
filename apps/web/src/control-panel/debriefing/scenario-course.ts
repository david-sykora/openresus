import type { Translator } from "@openresus/i18n";
import { resolveLocalizedText } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";
import type { PhaseInstance, ScenarioEnd } from "@openresus/timeline";

import { formatRunTime } from "../shell/format-run-time.js";
import { runMsAt } from "../shell/run-clock.js";

import type { RunClock } from "../shell/run-clock.js";
import type { KeyTask } from "./key-time-model.js";

/** Translates one key. */
type Translate = Translator["t"];

/** How a phase of the lane "Phases" is tinted (DB-01): a deterioration branch, the end of the story, or any other. */
export type PhaseLaneKind = "deterioration" | "end" | "normal";

/**
 * The key tasks of a scenario in the order the file names them, with their labels and deadlines.
 * A name that matches no task is left out.
 *
 * @param definition - The scenario file; `undefined` gives none.
 * @param locale - The language of the viewer.
 */
export function keyTasksOf(
  definition: ScenarioDefinition | undefined,
  locale: TextLocale,
): readonly KeyTask[] {
  if (definition === undefined) {
    return [];
  }
  const tasks: readonly KeyTask[] = [
    ...definition.phases.flatMap((phase) =>
      phase.tasks.map((task) => ({
        id: task.id,
        label: resolveLocalizedText(task.label, locale),
        deadlineMs: task.deadlineMs,
      })),
    ),
    ...definition.extraTasks.flatMap((group) =>
      group.tasks.map((task) => ({
        id: task.id,
        label: resolveLocalizedText(task.label, locale),
        deadlineMs: undefined,
      })),
    ),
  ];
  return definition.keyTasks.flatMap((id) => tasks.filter((task) => task.id === id).slice(0, 1));
}

/**
 * The tint of a phase of the lane: a deterioration phase is danger, a phase without transitions
 * that is no deterioration is the end of the story (ok), the rest are raised.
 *
 * @param definition - The scenario file; `undefined` gives `normal` for every phase.
 * @param phaseId - The phase.
 */
export function phaseLaneKind(
  definition: ScenarioDefinition | undefined,
  phaseId: string,
): PhaseLaneKind {
  const phase = definition?.phases.find((candidate) => candidate.id === phaseId);
  if (phase === undefined) {
    return "normal";
  }
  if (phase.deterioration === true) {
    return "deterioration";
  }
  return phase.transitions.length === 0 ? "end" : "normal";
}

/** What {@link courseText} reads. */
export interface CourseInput {
  readonly t: Translate;
  readonly definition: ScenarioDefinition | undefined;
  readonly phases: readonly PhaseInstance[];
  readonly scenarioEnd: ScenarioEnd | null;
  readonly clock: RunClock;
}

/**
 * The line under the lanes: "Course: <n> phases, <k> branches. Scenario ended at m:ss (<cause>),
 * run ended at m:ss." (DB-01). A branch is a phase of deterioration the run entered; the end of the
 * scenario and of the run are left out while they have not happened.
 *
 * @param input - The phases the run entered, the end of the scenario and the run clock.
 * @returns The text; `undefined` when the log has no phase.
 */
export function courseText(input: CourseInput): string | undefined {
  const { t, phases, scenarioEnd, clock } = input;
  if (phases.length === 0) {
    return undefined;
  }
  const branches = phases.filter(
    (phase) => phaseLaneKind(input.definition, phase.phaseId) === "deterioration",
  ).length;
  const params = {
    phases: t("controlPanel.debriefing.timeline.course.phaseCount", { count: phases.length }),
    branches: t("controlPanel.debriefing.timeline.course.branchCount", { count: branches }),
  };
  const runEnd =
    clock.endedAtMs === null ? undefined : formatRunTime(runMsAt(clock, clock.endedAtMs));
  const scenario =
    scenarioEnd === null
      ? undefined
      : {
          time: formatRunTime(runMsAt(clock, scenarioEnd.atMs)),
          cause:
            scenarioEnd.cause === "finished"
              ? t("controlPanel.debriefing.timeline.course.finished")
              : t("controlPanel.debriefing.timeline.course.stopped"),
        };
  if (scenario !== undefined && runEnd !== undefined) {
    return t("controlPanel.debriefing.timeline.course.both", {
      ...params,
      scenario: scenario.time,
      cause: scenario.cause,
      run: runEnd,
    });
  }
  if (scenario !== undefined) {
    return t("controlPanel.debriefing.timeline.course.scenarioOnly", {
      ...params,
      scenario: scenario.time,
      cause: scenario.cause,
    });
  }
  return runEnd === undefined
    ? t("controlPanel.debriefing.timeline.course.path", params)
    : t("controlPanel.debriefing.timeline.course.runOnly", { ...params, run: runEnd });
}
