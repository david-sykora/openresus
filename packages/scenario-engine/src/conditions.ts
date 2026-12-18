import { matchesChecklistMatcher } from "@openresus/timeline";
import type { TimelineItem } from "@openresus/timeline";

import { breachSince } from "./breaches.js";
import { toChecklistMatcher } from "./compile-checklist.js";
import { currentPhase } from "./current-phase.js";

import type { EngineState } from "./engine-types.js";
import type {
  ScenarioDefinition,
  ScenarioPhase,
  ScenarioTransition,
  TransitionOf,
} from "./schema.js";

/** What a condition looks at. */
export interface ConditionContext {
  readonly definition: ScenarioDefinition;
  readonly state: EngineState;
  /** Scenario time of the input. */
  readonly nowMs: number;
  /** The ids of the tasks that are met by the evaluation that comes with the input. */
  readonly metTasks: ReadonlySet<string>;
  /** The item of an `entry` input; `undefined` for any other input. */
  readonly item: TimelineItem | undefined;
}

/** The ids of the tasks of a phase. */
function phaseTaskIds(phase: ScenarioPhase): readonly string[] {
  return phase.tasks.map((task) => task.id);
}

/** Whether a `task` condition holds: every named task (or every task of the phase) and every `needs` task is met. */
function tasksHold(
  condition: TransitionOf<"task">["condition"],
  phase: ScenarioPhase,
  met: ReadonlySet<string>,
): boolean {
  const named = condition.tasks === "all" ? phaseTaskIds(phase) : condition.tasks;
  return (
    named.length > 0 &&
    named.every((id) => met.has(id)) &&
    (condition.needs ?? []).every((id) => met.has(id))
  );
}

/** Whether a vital has been beyond the bound of a `patient` transition for long enough. */
function breachHolds(
  transition: TransitionOf<"patient">,
  index: number,
  context: ConditionContext,
): boolean {
  const since = breachSince(context.state, index);
  return since !== undefined && context.nowMs - since >= transition.condition.forMs;
}

/**
 * Tells whether the condition of a transition holds on an input. `monitor` holds on the
 * input whose item meets the matcher (an edge: it is not remembered), `task` when the tasks are
 * met in the evaluation of the input, `patient` when a vital has been beyond its bound for
 * `forMs`, `time` when the phase is `afterMs` old, and `instructor` never holds by itself.
 *
 * @param transition - A transition of the current phase.
 * @param index - Its index in the phase.
 * @param context - The state and the input.
 * @returns `true` when it holds.
 */
export function holds(
  transition: ScenarioTransition,
  index: number,
  context: ConditionContext,
): boolean {
  switch (transition.source) {
    case "monitor":
      return (
        context.item !== undefined &&
        matchesChecklistMatcher(
          toChecklistMatcher(transition.condition, context.definition.patient.weightKg),
          context.item,
        )
      );
    case "task":
      return tasksHold(
        transition.condition,
        currentPhase(context.definition, context.state),
        context.metTasks,
      );
    case "patient":
      return breachHolds(transition, index, context);
    case "time":
      return context.nowMs - context.state.phaseEnteredAtMs >= transition.condition.afterMs;
    case "instructor":
      return false;
    default: {
      const unexpected: never = transition;
      return unexpected;
    }
  }
}

/**
 * The index of the first transition of the current phase that holds, in file order, skipping the
 * ones the instructor cancelled or rejected.
 *
 * @param context - The state and the input.
 * @returns The index; `undefined` when none holds.
 */
export function firstHoldingTransition(context: ConditionContext): number | undefined {
  const phase = currentPhase(context.definition, context.state);
  const index = phase.transitions.findIndex(
    (transition, candidate) =>
      !context.state.suppressed.includes(candidate) && holds(transition, candidate, context),
  );
  return index === -1 ? undefined : index;
}
