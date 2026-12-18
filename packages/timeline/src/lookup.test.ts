import { describe, expect, it } from "vitest";

import { BUILTIN_EVENT_CATALOGUE } from "./builtin-event-catalogue.js";
import { findBuiltinCatalogueItem, findCatalogueItem } from "./lookup.js";

describe("lookup", () => {
  it("finds an item of a catalogue by its key", () => {
    expect(findCatalogueItem(BUILTIN_EVENT_CATALOGUE, "adrenaline")?.category).toBe("drug");
    expect(findBuiltinCatalogueItem("rosc")?.category).toBe("state");
  });

  it("finds no item for a key the catalogue does not have", () => {
    expect(findCatalogueItem(BUILTIN_EVENT_CATALOGUE, "heparin")).toBeUndefined();
    expect(findBuiltinCatalogueItem("")).toBeUndefined();
    expect(findBuiltinCatalogueItem("Adrenaline")).toBeUndefined();
  });
});
