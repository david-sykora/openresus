import { describe, expect, it } from "vitest";

import type { EventCatalogueItem } from "@openresus/protocol";

import { sheetLayout } from "./sheet-layout.js";

function ids(items: readonly EventCatalogueItem[]): readonly string[] {
  return items.map((item) => item.id);
}

describe("sheetLayout", () => {
  it("gives the first four drugs of the catalogue a row and keeps the others for the dialog", () => {
    const layout = sheetLayout();

    expect(ids(layout.quickDrugs)).toEqual([
      "adrenaline",
      "amiodarone",
      "magnesium-sulfate",
      "crystalloid",
    ]);
    expect(ids(layout.furtherDrugs)).toEqual([
      "lidocaine",
      "atropine",
      "calcium-chloride",
      "sodium-bicarbonate",
    ]);
    expect(layout.customDrug?.id).toBe("other-drug");
  });

  it("puts the four calls in the grid and the resuscitation team call under it", () => {
    const layout = sheetLayout();

    expect(ids(layout.callGrid)).toEqual([
      "ems-called",
      "ems-arrived",
      "hems-called",
      "hems-arrived",
    ]);
    expect(ids(layout.wideCalls)).toEqual(["resus-team-called"]);
  });

  it("gives the common procedures a tile and every other procedure and state item a place behind More procedures", () => {
    const layout = sheetLayout();

    expect(ids(layout.procedures)).toEqual([
      "supraglottic-airway",
      "intubation",
      "bag-mask-ventilation",
      "iv-access",
      "io-access",
      "rosc",
    ]);
    expect(ids(layout.furtherProcedures)).toEqual(["rhythm-check", "pulse-check", "cpr-ended"]);
  });
});
