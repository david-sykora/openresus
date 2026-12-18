import { MAX_CHECKLIST_ITEMS } from "@openresus/protocol";

import { issue } from "./issues.js";

import type { ScenarioIssue } from "./issues.js";
import type { ScenarioDefinition } from "./schema.js";

/** Every task id of a scenario (phases, then extra groups), with the path of its `id`. */
function taskIds(
  scenario: ScenarioDefinition,
): readonly (readonly [string, readonly (string | number)[]])[] {
  const found: (readonly [string, readonly (string | number)[]])[] = [];
  scenario.phases.forEach((phase, phaseIndex) => {
    phase.tasks.forEach((task, taskIndex) => {
      found.push([task.id, ["phases", phaseIndex, "tasks", taskIndex, "id"]]);
    });
  });
  scenario.extraTasks.forEach((group, groupIndex) => {
    group.tasks.forEach((task, taskIndex) => {
      found.push([task.id, ["extraTasks", groupIndex, "tasks", taskIndex, "id"]]);
    });
  });
  return found;
}

/**
 * The errors of ids used twice: two phases with one id, an extra group whose id is a phase id or
 * another group's id (phases and groups are the categories of the compiled checklist), and two
 * tasks with one id anywhere in the scenario.
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per repeated id, at the repetition.
 */
export function duplicateIdIssues(scenario: ScenarioDefinition): readonly ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const categories = new Set<string>();
  scenario.phases.forEach((phase, index) => {
    if (categories.has(phase.id)) {
      issues.push(issue("duplicatePhaseId", ["phases", index, "id"], { id: phase.id }));
    }
    categories.add(phase.id);
  });
  scenario.extraTasks.forEach((group, index) => {
    if (categories.has(group.id)) {
      issues.push(issue("duplicateGroupId", ["extraTasks", index, "id"], { id: group.id }));
    }
    categories.add(group.id);
  });
  const tasks = new Set<string>();
  for (const [id, path] of taskIds(scenario)) {
    if (tasks.has(id)) {
      issues.push(issue("duplicateTaskId", path, { id }));
    }
    tasks.add(id);
  }
  return issues;
}

/**
 * The errors of a transition that points nowhere or backwards: a target that is not a phase, or a
 * phase earlier than or equal to the current one in file order (a scenario has no loops; the
 * instructor can still jump back by hand).
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per bad target.
 */
export function transitionTargetIssues(scenario: ScenarioDefinition): readonly ScenarioIssue[] {
  const order = new Map(scenario.phases.map((phase, index) => [phase.id, index]));
  const issues: ScenarioIssue[] = [];
  scenario.phases.forEach((phase, phaseIndex) => {
    phase.transitions.forEach((transition, transitionIndex) => {
      const path = ["phases", phaseIndex, "transitions", transitionIndex, "to"];
      const target = order.get(transition.to);
      if (target === undefined) {
        issues.push(issue("unknownPhase", path, { to: transition.to }));
      } else if (target <= phaseIndex) {
        issues.push(issue("backwardTransition", path, { to: transition.to, from: phase.id }));
      }
    });
  });
  return issues;
}

/**
 * The errors of a task id that no task has: in the `tasks` and `needs` of a `task` transition and
 * in the key tasks.
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per unknown task id.
 */
export function unknownTaskIssues(scenario: ScenarioDefinition): readonly ScenarioIssue[] {
  const known = new Set(taskIds(scenario).map(([id]) => id));
  const issues: ScenarioIssue[] = [];
  scenario.keyTasks.forEach((id, index) => {
    if (!known.has(id)) {
      issues.push(issue("unknownKeyTask", ["keyTasks", index], { id }));
    }
  });
  scenario.phases.forEach((phase, phaseIndex) => {
    phase.transitions.forEach((transition, transitionIndex) => {
      if (transition.source !== "task") {
        return;
      }
      const base = ["phases", phaseIndex, "transitions", transitionIndex, "condition"];
      const { tasks, needs } = transition.condition;
      const listed = tasks === "all" ? [] : tasks;
      listed.forEach((id, index) => {
        if (!known.has(id)) {
          issues.push(issue("unknownTask", [...base, "tasks", index], { id }));
        }
      });
      (needs ?? []).forEach((id, index) => {
        if (!known.has(id)) {
          issues.push(issue("unknownTask", [...base, "needs", index], { id }));
        }
      });
    });
  });
  return issues;
}

/**
 * The error for a scenario with more tasks than a checklist holds: the tasks of the phases and of
 * the extra groups together become the items of the compiled checklist (at most 160).
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue when there are too many tasks, else none.
 */
export function taskCountIssues(scenario: ScenarioDefinition): readonly ScenarioIssue[] {
  const count = taskIds(scenario).length;
  return count > MAX_CHECKLIST_ITEMS
    ? [issue("tooManyTasks", ["phases"], { count, max: MAX_CHECKLIST_ITEMS })]
    : [];
}
