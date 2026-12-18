import { describe, expect, it } from "vitest";

import { catalogues } from "../catalogues.generated.js";
import { entryCatalogues } from "../entry-catalogues.generated.js";
import { I18nError } from "../errors.js";
import { loadCatalogue } from "./load-catalogue.js";

const LOCALES = ["en", "cs"] as const;

function topLevelNames(locale: string): readonly string[] {
  return Object.keys(new Map(Object.entries(entryCatalogues)).get(locale) ?? {}).sort();
}

describe("entry catalogues", () => {
  it.each(LOCALES)(
    "LB-03 FD-05 hold the landing namespaces and only the names of the five monitors from the device catalogues in %s",
    (locale) => {
      expect(topLevelNames(locale)).toEqual(["common", "device", "landing"]);
      const entry = new Map(Object.entries(entryCatalogues)).get(locale);
      expect(entry?.["device"]).toEqual({
        monitorB8: { name: "MonitorB8" },
        monitorC3: { name: "MonitorC3" },
        monitorD3: { name: "MonitorD3" },
        monitorG1: { name: "MonitorG1" },
        monitorL15: { name: "MonitorL15" },
      });
      expect(JSON.stringify(entry).length).toBeLessThan(
        JSON.stringify(new Map(Object.entries(catalogues)).get(locale)).length / 4,
      );
    },
  );
});

describe("loadCatalogue", () => {
  it.each([...LOCALES, "uk"])("LB-03 gives the complete catalogue of %s", async (locale) => {
    expect(await loadCatalogue(locale)).toBe(new Map(Object.entries(catalogues)).get(locale));
  });

  it("LB-03 rejects a locale without a catalogue with UNKNOWN_LOCALE", async () => {
    await expect(loadCatalogue("de")).rejects.toMatchObject({
      constructor: I18nError,
      code: "UNKNOWN_LOCALE",
    });
  });
});
