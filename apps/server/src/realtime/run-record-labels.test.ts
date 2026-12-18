import { describe, expect, it } from "vitest";

import { catalogues } from "@openresus/i18n";
import type { MessageTree } from "@openresus/i18n";
import { BUILTIN_EVENT_CATALOGUE } from "@openresus/timeline";

const LOCALES = ["cs", "en"] as const;

/** The text at a dotted key (`controlPanel.events.item.rosc`) of a locale; `undefined` when there is none. */
function textAt(locale: string, key: string): string | undefined {
  let node: string | MessageTree | undefined = Object.entries(catalogues).find(
    ([tag]) => tag === locale,
  )?.[1];
  for (const segment of key.split(".")) {
    if (typeof node !== "object") {
      return undefined;
    }
    node = Object.entries(node).find(([name]) => name === segment)?.[1];
  }
  return typeof node === "string" ? node : undefined;
}

/** Every message key the built-in catalogue refers to. */
function referencedKeys(): readonly string[] {
  return BUILTIN_EVENT_CATALOGUE.items.map((item) => item.labelKey);
}

describe("labels of the run record", () => {
  it("refers to 23 event items", () => {
    expect(referencedKeys()).toHaveLength(23);
  });

  it.each(LOCALES)("has text in %s for every key the built-ins refer to", (locale) => {
    const missing = referencedKeys().filter((key) => (textAt(locale, key) ?? "") === "");

    expect(missing).toEqual([]);
  });

  it("names the supraglottic airway by its function", () => {
    expect(textAt("cs", "controlPanel.events.item.supraglotticAirway")).toBe(
      "Supraglotická pomůcka",
    );
    expect(textAt("en", "controlPanel.events.item.supraglotticAirway")).toBe("Supraglottic airway");
  });
});
