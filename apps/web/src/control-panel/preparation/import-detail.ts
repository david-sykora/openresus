import type { TextLocale } from "@openresus/protocol";
import { localizeScenario } from "@openresus/scenario-engine/authoring";
import type { ScenarioDefinition } from "@openresus/scenario-engine/authoring";

import { ScenarioDetailSchema } from "../client/scenario-catalogue.js";

import type { ScenarioDetail } from "../client/scenario-catalogue.js";

/**
 * The detail of an imported scenario for the card and the preview (SI-63): the definition with every
 * text in one language, in the shape of `GET /api/scenarios/:id` (`localizeScenario`, as the server
 * builds it for a built-in scenario). The definition was validated when the client read the imports,
 * so a result that does not fit the detail schema is a defect and gives `undefined`.
 *
 * @param definition - The definition of an imported scenario.
 * @param locale - The language of the app.
 */
export function importedDetailOf(
  definition: ScenarioDefinition,
  locale: TextLocale,
): ScenarioDetail | undefined {
  const parsed = ScenarioDetailSchema.safeParse(localizeScenario(definition, locale));
  return parsed.success ? parsed.data : undefined;
}
