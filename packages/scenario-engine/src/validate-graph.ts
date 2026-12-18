import { issue } from "./issues.js";

import type { ScenarioIssue } from "./issues.js";
import type { ScenarioDefinition } from "./schema.js";

/** The phases each phase can lead to, as indexes; targets that are not phases are left out. */
function successors(scenario: ScenarioDefinition): readonly (readonly number[])[] {
  const order = new Map(scenario.phases.map((phase, index) => [phase.id, index]));
  return scenario.phases.map((phase) =>
    phase.transitions.flatMap((transition): readonly number[] => {
      const target = order.get(transition.to);
      return target === undefined ? [] : [target];
    }),
  );
}

/** The phases reachable from `start` (not including it unless a cycle leads back). */
function reachableFrom(graph: readonly (readonly number[])[], start: number): ReadonlySet<number> {
  const seen = new Set<number>();
  const pending = [...(graph.at(start) ?? [])];
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    if (!seen.has(next)) {
      seen.add(next);
      pending.push(...(graph.at(next) ?? []));
    }
  }
  return seen;
}

/**
 * The warning for a phase that is unreachable: no chain of transitions from the first phase leads
 * to it.
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per unreachable phase.
 */
export function unreachablePhaseIssues(scenario: ScenarioDefinition): readonly ScenarioIssue[] {
  const reachable = reachableFrom(successors(scenario), 0);
  return scenario.phases.flatMap((phase, index): readonly ScenarioIssue[] =>
    index === 0 || reachable.has(index)
      ? []
      : [issue("unreachablePhase", ["phases", index], { id: phase.id })],
  );
}

/**
 * The warning for a deteriorating phase that has transitions but cannot lead to an end that is not
 * a deterioration (the team could never get the patient out of the branch).
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per such phase.
 */
export function deteriorationWithoutRecoveryIssues(
  scenario: ScenarioDefinition,
): readonly ScenarioIssue[] {
  const graph = successors(scenario);
  return scenario.phases.flatMap((phase, index): readonly ScenarioIssue[] => {
    if (phase.deterioration !== true || phase.transitions.length === 0) {
      return [];
    }
    const recovers = [...reachableFrom(graph, index)].some((target) => {
      const reached = scenario.phases.at(target);
      return reached?.transitions.length === 0 && reached.deterioration !== true;
    });
    return recovers
      ? []
      : [issue("deteriorationWithoutRecovery", ["phases", index], { id: phase.id })];
  });
}

/**
 * The warning for a transition listed after one that needs no condition: a `time` transition
 * after 0 ms, or an `instructor` transition (it only waits for the instructor). The later
 * transitions are still listed, but the author probably meant another order.
 *
 * @param scenario - A scenario that passed the schema.
 * @returns One issue per transition after an unconditional one.
 */
export function shadowedTransitionIssues(scenario: ScenarioDefinition): readonly ScenarioIssue[] {
  return scenario.phases.flatMap((phase, phaseIndex): readonly ScenarioIssue[] => {
    const firstUnconditional = phase.transitions.findIndex(
      (transition) =>
        transition.source === "instructor" ||
        (transition.source === "time" && transition.condition.afterMs === 0),
    );
    if (firstUnconditional === -1) {
      return [];
    }
    return phase.transitions
      .slice(firstUnconditional + 1)
      .map((_transition, offset) =>
        issue("shadowedTransition", [
          "phases",
          phaseIndex,
          "transitions",
          firstUnconditional + 1 + offset,
        ]),
      );
  });
}
