import type { ScenarioId, TextLocale } from "@openresus/protocol";
import { BUILTIN_SCENARIOS, listItemOf, localizeScenario } from "@openresus/scenario-engine";
import type {
  LocalizedScenario,
  ScenarioDefinition,
  ScenarioListItem,
} from "@openresus/scenario-engine";

import { ScenarioError } from "./scenario-error.js";

/** The built-in scenarios for the picker and the preview (SR-07). All methods are synchronous. */
export interface ScenarioService {
  /**
   * @param locale - The language of the texts.
   * @returns Every built-in scenario as the picker shows it, in file order.
   */
  list(locale: TextLocale): ScenarioListItem[];

  /**
   * @param scenarioId - The scenario.
   * @param locale - The language of the texts.
   * @returns The scenario with every text in one language.
   * @throws {ScenarioError} `NOT_FOUND` when no built-in scenario has that id.
   */
  get(scenarioId: ScenarioId, locale: TextLocale): LocalizedScenario;
}

/**
 * Creates the service over the built-in scenarios. There is no storage: the scenarios are part of
 * the build.
 *
 * @param scenarios - The scenarios to serve; the built-in ones when absent.
 * @returns The service.
 */
export function createScenarioService(
  scenarios: readonly ScenarioDefinition[] = BUILTIN_SCENARIOS,
): ScenarioService {
  return {
    list: (locale: TextLocale): ScenarioListItem[] =>
      scenarios.map((scenario) => listItemOf(scenario, locale)),
    get: (scenarioId: ScenarioId, locale: TextLocale): LocalizedScenario => {
      const found = scenarios.find((scenario) => scenario.id === scenarioId);
      if (found === undefined) {
        throw new ScenarioError("NOT_FOUND", "Scenario not found");
      }
      return localizeScenario(found, locale);
    },
  };
}
