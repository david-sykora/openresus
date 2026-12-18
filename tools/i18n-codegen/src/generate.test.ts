import { format } from "prettier";
import { describe, expect, it } from "vitest";

import { generateKeysSource, renderKeysSource } from "./generate.js";

import type { CatalogueEntry } from "./catalogue.js";
import type { SourceFormatter } from "./generate.js";

const PATH = "packages/i18n/locales/en/common.json";

function text(key: string, value: string): readonly [string, CatalogueEntry] {
  return [key, { kind: "text", key, path: PATH, text: value }];
}

const ENTRIES: ReadonlyMap<string, CatalogueEntry> = new Map<string, CatalogueEntry>([
  text("common.zeta", "Hello {name}"),
  text("common.alpha", "Plain"),
  [
    "common.items",
    {
      kind: "plural",
      key: "common.items",
      path: PATH,
      messages: new Map([
        ["one", "{count} item of {owner}"],
        ["other", "{count} items"],
      ]),
    },
  ],
]);

const formatWithPrettier: SourceFormatter = (source) =>
  format(source, { parser: "typescript", printWidth: 100, trailingComma: "all" });

describe("renderKeysSource", () => {
  it("lists the keys sorted in the TranslationKey union", () => {
    const source = renderKeysSource(ENTRIES);
    expect(source).toContain(
      'export type TranslationKey = | "common.alpha"\n| "common.items"\n| "common.zeta";',
    );
  });

  it("maps count to number and other placeholders to string or number", () => {
    const source = renderKeysSource(ENTRIES);
    expect(source).toContain('readonly "common.alpha": Record<never, never>;');
    expect(source).toContain(
      'readonly "common.items": { readonly count: number; readonly owner: string | number; };',
    );
    expect(source).toContain('readonly "common.zeta": { readonly name: string | number; };');
  });

  it("does not depend on the order of the entries", () => {
    const reversed = new Map([...ENTRIES].reverse());
    expect(renderKeysSource(reversed)).toBe(renderKeysSource(ENTRIES));
  });

  it("renders never for an empty catalogue", () => {
    expect(renderKeysSource(new Map())).toContain("export type TranslationKey = never;");
  });
});

describe("generateKeysSource", () => {
  it("returns the Prettier formatted source", async () => {
    const source = await generateKeysSource(ENTRIES, formatWithPrettier);
    expect(source).toContain(
      'export type TranslationKey = "common.alpha" | "common.items" | "common.zeta";',
    );
    expect(source).toBe(await formatWithPrettier(source));
    expect(source.endsWith("}\n")).toBe(true);
  });

  it("produces identical output on every run", async () => {
    const first = await generateKeysSource(ENTRIES, formatWithPrettier);
    const second = await generateKeysSource(new Map([...ENTRIES].reverse()), formatWithPrettier);
    expect(second).toBe(first);
  });
});
