import { ScenarioEngineError } from "./errors.js";

import type { EngineState } from "./engine-types.js";
import type { ScenarioDefinition, ScenarioPhase } from "./schema.js";

/**
 * The current phase of the state.
 *
 * @param definition - The scenario.
 * @param state - The state.
 * @returns The phase; the first one when the state names a phase the scenario does not have.
 */
export function currentPhase(definition: ScenarioDefinition, state: EngineState): ScenarioPhase {
  const found = definition.phases.at(state.phaseIndex) ?? definition.phases.at(0);
  if (found === undefined) {
    throw new ScenarioEngineError("EMPTY_SCENARIO", "a validated scenario has at least one phase");
  }
  return found;
}
