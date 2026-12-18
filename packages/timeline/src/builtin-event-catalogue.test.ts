import { describe, expect, it } from "vitest";

import { EventCatalogueSchema, kebabToCamel } from "@openresus/protocol";
import type { EventCatalogueItem } from "@openresus/protocol";

import { BUILTIN_EVENT_CATALOGUE } from "./builtin-event-catalogue.js";
import { formatDose } from "./dose-text.js";

/** The reviewed list of item ids. Items are append-only: add new ids at the end, never remove or rename (TE-09). */
const REVIEWED_ITEM_IDS = [
  "adrenaline",
  "amiodarone",
  "magnesium-sulfate",
  "crystalloid",
  "lidocaine",
  "atropine",
  "calcium-chloride",
  "sodium-bicarbonate",
  "other-drug",
  "ems-called",
  "ems-arrived",
  "hems-called",
  "hems-arrived",
  "resus-team-called",
  "supraglottic-airway",
  "intubation",
  "bag-mask-ventilation",
  "iv-access",
  "io-access",
  "rosc",
  "rhythm-check",
  "pulse-check",
  "cpr-ended",
] as const;

function item(id: string): EventCatalogueItem {
  const found = BUILTIN_EVENT_CATALOGUE.items.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`the built-in catalogue has no item ${id}`);
  }
  return found;
}

function idsOf(category: string): readonly string[] {
  return BUILTIN_EVENT_CATALOGUE.items
    .filter((candidate) => candidate.category === category)
    .map((candidate) => candidate.id);
}

describe("BUILTIN_EVENT_CATALOGUE", () => {
  it("is the catalogue builtin, version 2, and valid for its schema", () => {
    expect(BUILTIN_EVENT_CATALOGUE.id).toBe("builtin");
    expect(BUILTIN_EVENT_CATALOGUE.version).toBe(2);
    expect(EventCatalogueSchema.safeParse(BUILTIN_EVENT_CATALOGUE).success).toBe(true);
  });

  it("TE-09 holds exactly the reviewed item ids, in order", () => {
    expect(BUILTIN_EVENT_CATALOGUE.items.map((candidate) => candidate.id)).toEqual(
      REVIEWED_ITEM_IDS,
    );
  });

  it("groups the items into drugs, calls, procedures and states", () => {
    expect(idsOf("drug")).toEqual([
      "adrenaline",
      "amiodarone",
      "magnesium-sulfate",
      "crystalloid",
      "lidocaine",
      "atropine",
      "calcium-chloride",
      "sodium-bicarbonate",
      "other-drug",
    ]);
    expect(idsOf("call")).toEqual([
      "ems-called",
      "ems-arrived",
      "hems-called",
      "hems-arrived",
      "resus-team-called",
    ]);
    expect(idsOf("procedure")).toEqual([
      "supraglottic-airway",
      "intubation",
      "bag-mask-ventilation",
      "iv-access",
      "io-access",
    ]);
    expect(idsOf("state")).toEqual(["rosc", "rhythm-check", "pulse-check", "cpr-ended"]);
  });

  it.each([
    ["adrenaline", ["1 mg", "0.5 mg"]],
    ["amiodarone", ["300 mg", "150 mg"]],
    ["magnesium-sulfate", ["2 g"]],
    ["crystalloid", ["250 ml", "500 ml"]],
    ["lidocaine", ["100 mg", "50 mg"]],
    ["atropine", ["0.5 mg", "1 mg"]],
    ["calcium-chloride", ["10 ml 10%"]],
    ["sodium-bicarbonate", ["50 ml 8.4%", "100 ml 8.4%"]],
    ["other-drug", []],
  ])("offers the doses of %s, the first is the default", (id, doses) => {
    expect(item(id).doses.map((dose) => formatDose(dose, "en"))).toEqual(doses);
  });

  it("offers no single dose of 3 mg atropine: a bradycardia gets 0.5 mg, repeated", () => {
    expect(item("atropine").doses.map((dose) => dose.amount)).not.toContain(3);
  });

  it("names the strength of every volume of a solution", () => {
    for (const id of ["calcium-chloride", "sodium-bicarbonate"]) {
      for (const dose of item(id).doses) {
        expect(dose.concentrationPercent).toBeGreaterThan(0);
      }
    }
  });

  it("gives every drug the routes iv and io, and no other item a route or a dose", () => {
    for (const candidate of BUILTIN_EVENT_CATALOGUE.items) {
      if (candidate.category === "drug") {
        expect(candidate.routes.slice(0, 2)).toEqual(["iv", "io"]);
      } else {
        expect(candidate.routes).toEqual([]);
        expect(candidate.doses).toEqual([]);
      }
    }
  });

  it("gives adrenaline the route im, which its dose of 0.5 mg chooses first", () => {
    expect(item("adrenaline").routes).toEqual(["iv", "io", "im"]);
    expect(item("adrenaline").doses).toEqual([
      { amount: 1, unit: "mg" },
      { amount: 0.5, unit: "mg", route: "im" },
    ]);
  });

  it("gives another drug the routes im and in, and the other drugs iv and io only", () => {
    expect(item("other-drug").routes).toEqual(["iv", "io", "im", "in"]);
    for (const id of ["amiodarone", "atropine", "crystalloid", "sodium-bicarbonate"]) {
      expect(item(id).routes).toEqual(["iv", "io"]);
    }
  });

  it("asks for a name only for another drug", () => {
    const needsText = BUILTIN_EVENT_CATALOGUE.items
      .filter((candidate) => candidate.freeText === true)
      .map((candidate) => candidate.id);

    expect(needsText).toEqual(["other-drug"]);
  });

  it("pairs a call with the item that completes it", () => {
    const pairs = BUILTIN_EVENT_CATALOGUE.items
      .filter((candidate) => candidate.pairWith !== undefined)
      .map((candidate) => [candidate.id, candidate.pairWith]);

    expect(pairs).toEqual([
      ["ems-called", "ems-arrived"],
      ["hems-called", "hems-arrived"],
    ]);
  });

  it("labels every item with controlPanel.events.item.<camelCaseId>", () => {
    for (const candidate of BUILTIN_EVENT_CATALOGUE.items) {
      expect(candidate.labelKey).toBe(`controlPanel.events.item.${kebabToCamel(candidate.id)}`);
    }
    expect(item("supraglottic-airway").labelKey).toBe(
      "controlPanel.events.item.supraglotticAirway",
    );
  });
});
