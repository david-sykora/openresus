import { BUILTIN_SCENARIOS } from "./scenarios.generated.js";

import type { ScenarioDefinition } from "../schema.js";

/**
 * Looks a scenario up among the built-in ones.
 *
 * @param scenarioId - The scenario key.
 * @returns The scenario; `undefined` when no built-in scenario has that key.
 */
export function findBuiltinScenario(scenarioId: string): ScenarioDefinition | undefined {
  return BUILTIN_SCENARIOS.find((scenario) => scenario.id === scenarioId);
}
