import { LocalizedTextSchema, TEXT_LOCALES } from "@openresus/protocol";
import type { LocalizedText } from "@openresus/protocol";

import type { ScenarioDefinition } from "./schema.js";

/** One localized text of a scenario with the path it stands at. */
export interface ScenarioText {
  /** The path in the scenario, for example `phases[0].tasks[1].label`. */
  readonly path: string;
  readonly text: LocalizedText;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function collect(node: unknown, path: string, found: ScenarioText[]): void {
  if (Array.isArray(node)) {
    node.forEach((child: unknown, index) => {
      collect(child, `${path}[${String(index)}]`, found);
    });
    return;
  }
  if (!isRecord(node)) {
    return;
  }
  const text = LocalizedTextSchema.safeParse(node);
  if (text.success) {
    found.push({ path, text: text.data });
    return;
  }
  for (const [key, child] of Object.entries(node)) {
    collect(child, path === "" ? key : `${path}.${key}`, found);
  }
}

/**
 * Every localized text of a scenario file in file order: the title, the summary, the briefing, the
 * history, the clock, and the titles, descriptions, task labels, notes and transition labels of
 * the phases and of the extra tasks.
 *
 * @param definition - A validated scenario.
 * @returns The texts with their paths.
 */
export function scenarioTexts(definition: unknown): readonly ScenarioText[] {
  const found: ScenarioText[] = [];
  collect(definition, "", found);
  return found;
}

/**
 * The translations a scenario lacks: one line `<scenario id>: <path> (<language>)` for
 * every text without a language of `TEXT_LOCALES`. The built-in scenarios must have none; a
 * scenario an author writes needs only English.
 *
 * @param definition - A validated scenario.
 * @returns The missing translations; empty when every text has every language.
 */
export function missingTranslations(definition: Pick<ScenarioDefinition, "id">): readonly string[] {
  return scenarioTexts(definition).flatMap(({ path, text }) =>
    TEXT_LOCALES.filter((locale) => !Object.hasOwn(text, locale)).map(
      (locale) => `${definition.id}: ${path} (${locale})`,
    ),
  );
}
