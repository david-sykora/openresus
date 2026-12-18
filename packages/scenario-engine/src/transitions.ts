import { firstHoldingTransition } from "./conditions.js";
import { currentPhase } from "./current-phase.js";
import { enterPhase } from "./phase-entry.js";
import { reasonOf } from "./reasons.js";
import { record, scenarioMsAt } from "./step-result.js";

import type { ConditionContext } from "./conditions.js";
import type { EngineState, StepResult } from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

/** The index of the phase a transition of the current phase leads to; `-1` when there is none. */
export function targetIndexOf(
  definition: ScenarioDefinition,
  state: EngineState,
  transitionIndex: number,
): number {
  const transition = currentPhase(definition, state).transitions.at(transitionIndex);
  return transition === undefined
    ? -1
    : definition.phases.findIndex((phase) => phase.id === transition.to);
}

/**
 * Evaluates the transitions of the current phase on an input, in this order: a pending
 * transition whose time has come fires (cause `auto`); otherwise, when nothing is pending or
 * proposed, the first transition that holds becomes pending (mode `auto`, due after the hold) or a
 * proposal (mode `ask`) with the entry `scenarioTransitionProposed`. A transition that holds while
 * another is pending or proposed does nothing.
 *
 * @param definition - The scenario.
 * @param from - What has been decided so far.
 * @param context - The input, with the evaluation of the tasks.
 * @returns The result after the evaluation.
 */
export function evaluateTransitions(
  definition: ScenarioDefinition,
  from: StepResult,
  context: Omit<ConditionContext, "definition" | "state">,
): StepResult {
  const { state } = from;
  const { pending } = state;
  if (pending !== null) {
    return context.nowMs >= pending.dueAtMs
      ? enterPhase(
          definition,
          from,
          targetIndexOf(definition, state, pending.transitionIndex),
          "auto",
          context.nowMs,
        )
      : from;
  }
  if (state.proposal !== null) {
    return from;
  }
  const index = firstHoldingTransition({ ...context, definition, state });
  const phase = currentPhase(definition, state);
  const transition = index === undefined ? undefined : phase.transitions.at(index);
  if (index === undefined || transition === undefined) {
    return from;
  }
  const reason = reasonOf({
    definition,
    transition,
    item: context.item,
    phaseTaskCount: phase.tasks.length,
  });
  return record(definition, from, [
    {
      type: "scenarioTransitionProposed",
      payload: {
        transitionIndex: index,
        source: transition.source,
        reason,
        mode: state.mode,
        scenarioMs: scenarioMsAt(state, context.nowMs),
      },
    },
  ]);
}
