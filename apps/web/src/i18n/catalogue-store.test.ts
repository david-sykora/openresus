import { createRoot } from "solid-js";
import { describe, expect, it, vi } from "vitest";

import type { Catalogue } from "@openresus/i18n";
import { entryCatalogues, loadCatalogue } from "@openresus/i18n/entry";

import { createCatalogueStore } from "./catalogue-store.js";

import type { CatalogueSource } from "./catalogue-store.js";

const ENTRY = {
  en: { common: { name: "OpenResus" } },
  cs: { common: { name: "OpenResus" } },
};
const FULL_CS: Catalogue = { common: { name: "OpenResus" }, controlPanel: { title: "Panel" } };

function sourceOf(load: CatalogueSource["load"]): CatalogueSource {
  return { entry: ENTRY, load };
}

function inRoot<TResult>(run: () => TResult): TResult {
  return createRoot((dispose) => {
    const result = run();
    dispose();
    return result;
  });
}

describe("catalogue store", () => {
  it("LB-03 holds the entry catalogues at once and names their locales", () => {
    inRoot(() => {
      const store = createCatalogueStore(sourceOf(() => Promise.resolve(FULL_CS)));
      expect(store.catalogues()).toBe(ENTRY);
      expect(store.locales).toEqual(["en", "cs"]);
      expect(store.wanted()).toBe(false);
    });
  });

  it("wants the complete catalogue only while a route holds it, however many hold it", () => {
    inRoot(() => {
      const store = createCatalogueStore(sourceOf(() => Promise.resolve(FULL_CS)));
      const first = store.hold();
      const second = store.hold();
      expect(store.wanted()).toBe(true);
      first();
      first();
      expect(store.wanted()).toBe(true);
      second();
      expect(store.wanted()).toBe(false);
    });
  });

  it("does not want the complete catalogue because one was loaded", async () => {
    const store = createRoot(() => createCatalogueStore(sourceOf(() => Promise.resolve(FULL_CS))));
    await store.load("cs");
    expect(store.wanted()).toBe(false);
  });

  it("LB-03 replaces the catalogue of a locale with the complete one once it is loaded", async () => {
    const load = vi.fn<CatalogueSource["load"]>(() => Promise.resolve(FULL_CS));
    const store = createRoot(() => createCatalogueStore(sourceOf(load)));
    await store.load("cs");
    expect(store.catalogues()).toEqual({ en: ENTRY.en, cs: FULL_CS });
    expect(load).toHaveBeenCalledWith("cs");
  });

  it("LB-03 loads a locale once, however often and however fast it is asked", async () => {
    const load = vi.fn<CatalogueSource["load"]>(() => Promise.resolve(FULL_CS));
    const store = createRoot(() => createCatalogueStore(sourceOf(load)));
    await Promise.all([store.load("cs"), store.load("cs")]);
    await store.load("cs");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("LB-03 forgets a failed load, so the next call tries again, and reports the failure", async () => {
    const load = vi
      .fn<CatalogueSource["load"]>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(FULL_CS);
    const store = createRoot(() => createCatalogueStore(sourceOf(load)));
    await expect(store.load("cs")).rejects.toThrow("offline");
    expect(store.catalogues()).toBe(ENTRY);
    await store.load("cs");
    expect(store.catalogues()).toEqual({ en: ENTRY.en, cs: FULL_CS });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("lists uk among the entry locales and loads its complete catalogue on demand like cs", async () => {
    await createRoot(async (dispose) => {
      const store = createCatalogueStore({ entry: entryCatalogues, load: loadCatalogue });
      expect([...store.locales].sort()).toEqual(["cs", "en", "uk"]);
      await store.load("uk");
      const loaded = new Map(Object.entries(store.catalogues())).get("uk");
      expect(loaded).toBeDefined();
      expect(Object.keys(loaded ?? {})).toContain("controlPanel");
      dispose();
    });
  });
});
