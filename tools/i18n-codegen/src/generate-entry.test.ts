import { format } from "prettier";
import { describe, expect, it } from "vitest";

import { generateEntrySource, renderEntrySource } from "./generate-entry.js";
import { LOCALES_DIR, loadCatalogues } from "./load.js";

import type { EntryPlan } from "./entry-plan.js";
import type { SourceFormatter } from "./generate.js";
import type { SystemAccess } from "./system.js";

const formatWithPrettier: SourceFormatter = (source) =>
  format(source, { parser: "typescript", printWidth: 100, trailingComma: "all" });

function loadedFrom(files: Readonly<Record<string, string>>): ReturnType<typeof loadCatalogues> {
  const system: SystemAccess = {
    listFiles: (): readonly string[] => Object.keys(files).map((name) => `${LOCALES_DIR}/${name}`),
    readTextFile: (path: string): string | undefined => files[path.slice(LOCALES_DIR.length + 1)],
    writeTextFile: (): void => {
      throw new Error("not expected");
    },
  };
  return loadCatalogues(system);
}

const PLAN: EntryPlan = { namespaces: ["common"], keys: ["device.monitorL15.name", "ui.copy"] };

const FILES = {
  "en/common.json": '{"app":{"name":"x"}}',
  "en/control-panel.json": '{"shell":{"title":"T"}}',
  "en/device.monitor-l15.json": '{"name":"L","screen":{"title":"S"}}',
  "en/ui.json":
    '{"copy":{"action":"Copy","count":{"one":"{count} item","other":"{count} items"}},"x":"X"}',
  "cs/common.json": '{"app":{"name":"y"}}',
  "cs/control-panel.json": '{"shell":{"title":"T"}}',
  "cs/device.monitor-l15.json": '{"name":"L","screen":{"title":"S"}}',
  "cs/ui.json":
    '{"copy":{"action":"Kopírovat","count":{"one":"{count} věc","few":"{count} věci","many":"{count} věci","other":"{count} věcí"}},"x":"X"}',
};

const LOADED = loadedFrom(FILES);

describe("renderEntrySource", () => {
  const source = renderEntrySource(LOADED, PLAN);

  it("imports only the files of the planned namespaces", () => {
    expect(source).toContain('import enCommon from "../locales/en/common.json" with');
    expect(source).toContain('import csCommon from "../locales/cs/common.json" with');
    expect(source).not.toMatch(/import \w+ from "[^"]*control-panel/u);
    expect(source).not.toMatch(/import \w+ from "[^"]*monitor-l15/u);
  });

  it("copies the planned keys, with a plural message as its categories, into the entry of each locale", () => {
    expect(source).toContain('"device": { "monitorL15": { "name": "L" } }');
    expect(source).toContain(
      '"copy": { "action": "Copy", "count": {"one":"{count} item","other":"{count} items"} }',
    );
    expect(source).toContain('"action": "Kopírovat"');
  });

  it("holds no loader: the complete catalogues come from their own module", () => {
    expect(source).not.toContain("import(");
    expect(source).not.toContain("restLoaders");
    expect(source).toContain('import type { Catalogues } from "./catalogue-types.js";');
  });

  it("does not depend on the order of the files", () => {
    const reversed = Object.fromEntries(Object.entries(FILES).reverse());
    expect(renderEntrySource(loadedFrom(reversed), PLAN)).toBe(source);
  });

  it("renders a locale with only the entry namespace", () => {
    const loaded = loadedFrom({ "en/common.json": "{}" });
    const plan: EntryPlan = { namespaces: ["common"], keys: [] };
    expect(renderEntrySource(loaded, plan)).toContain('"en": { "common": enCommon },');
  });
});

describe("generateEntrySource", () => {
  it("returns Prettier formatted source that is stable under another run", async () => {
    const generated = await generateEntrySource(loadedFrom(FILES), PLAN, formatWithPrettier);
    expect(generated).toBe(await formatWithPrettier(generated));
    expect(generated).toContain("export const entryCatalogues");
  });
});
