import { ScenarioEngineError } from "./errors.js";

import type { EngineState } from "./engine-types.js";
import type { ScenarioDefinition } from "./schema.js";

/**
 * The state of a scenario that is selected and has not started: the first phase, the default mode
 * of the scenario, nothing pending.
 *
 * @param definition - A validated scenario.
 * @returns The initial state.
 * @throws {ScenarioEngineError} `EMPTY_SCENARIO` for a scenario with no phase (not validated).
 */
export function initialState(definition: ScenarioDefinition): EngineState {
  const first = definition.phases[0];
  if (first === undefined) {
    throw new ScenarioEngineError("EMPTY_SCENARIO", "a validated scenario has at least one phase");
  }
  return {
    scenarioId: definition.id,
    version: definition.version,
    status: "selected",
    mode: definition.transitionMode,
    phaseId: first.id,
    phaseIndex: 0,
    phaseEnteredAtMs: 0,
    startedAtMs: null,
    pending: null,
    proposal: null,
    suppressed: [],
    vitalBreaches: {},
    overridden: false,
    endCause: null,
  };
}
