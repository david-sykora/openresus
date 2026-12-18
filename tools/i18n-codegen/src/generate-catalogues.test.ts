import { format } from "prettier";
import { describe, expect, it } from "vitest";

import { generateCataloguesSource, renderCataloguesSource } from "./generate-catalogues.js";
import { LOCALES_DIR } from "./load.js";

import type { SourceFormatter } from "./generate.js";
import type { CatalogueFileRef } from "./load.js";

function file(locale: string, fileName: string): CatalogueFileRef {
  return { locale, fileName, path: `${LOCALES_DIR}/${locale}/${fileName}` };
}

const formatWithPrettier: SourceFormatter = (source) =>
  format(source, { parser: "typescript", printWidth: 100, trailingComma: "all" });

describe("renderCataloguesSource", () => {
  it("imports every catalogue file as JSON", () => {
    const source = renderCataloguesSource([file("en", "common.json"), file("cs", "common.json")]);
    expect(source).toContain(
      'import csCommon from "../locales/cs/common.json" with { type: "json" };',
    );
    expect(source).toContain(
      'import enCommon from "../locales/en/common.json" with { type: "json" };',
    );
  });

  it("builds one catalogue per locale folder, sorted", () => {
    const source = renderCataloguesSource([file("en", "common.json"), file("cs", "common.json")]);
    expect(source).toContain('"cs": { "common": csCommon },\n"en": { "common": enCommon },');
  });

  it("nests namespaces the way keys are built", () => {
    const source = renderCataloguesSource([
      file("en", "device.monitor-l15.json"),
      file("en", "control-panel.json"),
    ]);
    expect(source).toContain("enDeviceMonitorL15");
    expect(source).toContain(
      '"en": { "controlPanel": enControlPanel, "device": { "monitorL15": enDeviceMonitorL15 } },',
    );
  });

  it("merges a namespace that is both a file and the prefix of other files", () => {
    const source = renderCataloguesSource([
      file("en", "device.json"),
      file("en", "device.monitor-l15.json"),
    ]);
    expect(source).toContain('"device": { ...enDevice, "monitorL15": enDeviceMonitorL15 }');
  });

  it("gives identifiers to locales with a region", () => {
    const source = renderCataloguesSource([file("pt-BR", "common.json")]);
    expect(source).toContain("import ptBRCommon from");
    expect(source).toContain('"pt-BR": { "common": ptBRCommon }');
  });

  it("renders an empty catalogues object without files", () => {
    const source = renderCataloguesSource([]);
    expect(source).toContain("export const catalogues: Catalogues = {\n};");
    expect(source).not.toContain("with { type");
  });

  it("does not depend on the order of the files", () => {
    const files = [file("en", "common.json"), file("cs", "common.json"), file("en", "a.json")];
    expect(renderCataloguesSource([...files].reverse())).toBe(renderCataloguesSource(files));
  });

  it("skips files whose name is not a valid namespace", () => {
    expect(renderCataloguesSource([file("en", "Bad.json")])).not.toContain("Bad");
  });

  it("appends a number when two files would get the same identifier", () => {
    const source = renderCataloguesSource([file("en", "a-b.json"), file("en", "a.b.json")]);
    expect(source).toContain("import enAB from");
    expect(source).toContain("import enAB2 from");
  });
});

describe("generateCataloguesSource", () => {
  it("returns Prettier formatted source that is stable under another run", async () => {
    const files = [file("en", "common.json"), file("cs", "common.json")];
    const source = await generateCataloguesSource(files, formatWithPrettier);
    expect(source).toBe(await formatWithPrettier(source));
    expect(source).toContain("cs: { common: csCommon },");
  });
});
