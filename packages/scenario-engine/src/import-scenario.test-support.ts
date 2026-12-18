import { TEXT_LOCALES } from "@openresus/protocol";
import type { TextLocale } from "@openresus/protocol";

import { scenarioInput } from "./test-fixtures.test-support.js";

function isMap(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Rewrites every text of a raw file (a map with a string under `en`, `cs` or `uk`) with a function.
 *
 * @param node - A raw file or a part of it.
 * @param rewrite - Gets the text and returns the text that replaces it.
 * @returns A copy with the rewritten texts.
 */
export function mapTexts(
  node: unknown,
  rewrite: (text: Readonly<Record<string, unknown>>) => unknown,
): unknown {
  if (Array.isArray(node)) {
    const items: readonly unknown[] = node;
    return items.map((item) => mapTexts(item, rewrite));
  }
  if (!isMap(node)) {
    return node;
  }
  if (TEXT_LOCALES.some((locale) => typeof Reflect.get(node, locale) === "string")) {
    return rewrite(node);
  }
  return Object.fromEntries(
    Object.entries(node).map(([key, child]): [string, unknown] => [key, mapTexts(child, rewrite)]),
  );
}

/**
 * The test scenario with every text in the given languages only (the test scenario has `en` and
 * `cs`; `uk` is the Czech text marked).
 *
 * @param keep - The languages every text keeps.
 * @param overrides - Fields of the raw test file to replace before the texts are rewritten.
 * @returns The raw file.
 */
export function scenarioIn(
  keep: readonly TextLocale[],
  overrides: Readonly<Record<string, unknown>> = {},
): unknown {
  return mapTexts(scenarioInput(overrides), (text) =>
    Object.fromEntries(
      keep.map((locale): [string, unknown] => [
        locale,
        locale === "uk" ? `UK ${String(Reflect.get(text, "cs"))}` : Reflect.get(text, locale),
      ]),
    ),
  );
}
