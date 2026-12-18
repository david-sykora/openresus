import { deepFreeze } from "../deep-freeze.js";
import { ScenarioFileSchema } from "../schema.js";

import type { ScenarioDefinition, ScenarioFileInput } from "../schema.js";

/**
 * Turns the data of a generated module into scenarios: parsed again by the schema (which gives
 * the branded ids) and deep-frozen. The build already validated the data, so this cannot fail for
 * a generated file that is up to date.
 *
 * @param data - The scenarios as the codegen wrote them.
 * @returns The frozen scenarios.
 */
export function freezeScenarios(data: readonly ScenarioFileInput[]): readonly ScenarioDefinition[] {
  return deepFreeze(data.map((input) => ScenarioFileSchema.parse(input)));
}
