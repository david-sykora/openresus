import type { LocalizedText } from "@openresus/protocol";

import type { ScenarioDefinition } from "./schema.js";

/** What the picker shows of a scenario without opening it. */
export interface ScenarioSummary {
  /** Number of phases. */
  readonly phaseCount: number;
  /** Number of tasks in the phases (not the extra tasks). */
  readonly taskCount: number;
  /** Number of tasks of phases and extra tasks that tick by themselves. */
  readonly autoTaskCount: number;
  /** Number of extra tasks. */
  readonly extraTaskCount: number;
  readonly estimatedMinutes: number;
  /** The titles of the phases in order. */
  readonly phaseTitles: readonly LocalizedText[];
}

/**
 * Summarises a scenario for the picker.
 *
 * @param definition - A validated scenario.
 * @returns The counts, the estimated time and the phase titles.
 */
export function summarizeScenario(definition: ScenarioDefinition): ScenarioSummary {
  const phaseTasks = definition.phases.flatMap((phase) => phase.tasks);
  const extraTasks = definition.extraTasks.flatMap((group) => group.tasks);
  return {
    phaseCount: definition.phases.length,
    taskCount: phaseTasks.length,
    autoTaskCount: [...phaseTasks, ...extraTasks].filter((task) => task.auto !== undefined).length,
    extraTaskCount: extraTasks.length,
    estimatedMinutes: definition.estimatedMinutes,
    phaseTitles: definition.phases.map((phase) => phase.title),
  };
}
