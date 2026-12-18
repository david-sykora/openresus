import { describe, expect, it } from "vitest";

import {
  EventCatalogueItemSchema,
  EventCatalogueSchema,
  MAX_ITEM_DOSES,
} from "./event-catalogue.js";
import { kebabToCamel } from "./kebab-to-camel.js";

function drug(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "adrenaline",
    category: "drug",
    labelKey: "controlPanel.events.item.adrenaline",
    doses: [
      { amount: 1, unit: "mg" },
      { amount: 0.5, unit: "mg", route: "im" },
    ],
    routes: ["iv", "io", "im"],
    ...overrides,
  };
}

function call(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    category: "call",
    labelKey: `controlPanel.events.item.${kebabToCamel(id)}`,
    doses: [],
    routes: [],
    ...overrides,
  };
}

function itemOk(value: unknown): boolean {
  return EventCatalogueItemSchema.safeParse(value).success;
}

function catalogueOk(value: unknown): boolean {
  return EventCatalogueSchema.safeParse(value).success;
}

describe("EventCatalogueItemSchema", () => {
  it("accepts a drug with doses and routes and a call that is paired", () => {
    expect(itemOk(drug())).toBe(true);
    expect(itemOk(call("ems-called", { pairWith: "ems-arrived" }))).toBe(true);
    expect(
      itemOk(
        drug({
          id: "other-drug",
          labelKey: "controlPanel.events.item.otherDrug",
          doses: [],
          freeText: true,
        }),
      ),
    ).toBe(true);
  });

  it("accepts the four routes iv, io, im and in, and a dose with a strength", () => {
    expect(itemOk(drug({ routes: ["iv", "io", "im", "in"] }))).toBe(true);
    expect(itemOk(drug({ doses: [{ amount: 50, unit: "ml", concentrationPercent: 8.4 }] }))).toBe(
      true,
    );
    expect(itemOk(drug({ doses: [{ amount: 500, unit: "µg" }] }))).toBe(true);
  });

  it.each([
    [0, true],
    [MAX_ITEM_DOSES, true],
    [MAX_ITEM_DOSES + 1, false],
  ])("an item with %d doses is accepted: %s", (count, accepted) => {
    const doses = Array.from({ length: count }, (_value, index) => ({
      amount: index + 1,
      unit: "mg",
    }));

    expect(itemOk(drug({ doses }))).toBe(accepted);
  });

  it.each([
    ["a category that does not exist", drug({ category: "device" })],
    ["a label key of another item", drug({ labelKey: "controlPanel.events.item.amiodarone" })],
    [
      "a label key outside the events group",
      drug({ labelKey: "controlPanel.checklist.adrenaline" }),
    ],
    [
      "a label key that is not camelCase",
      drug({ labelKey: "controlPanel.events.item.Adrenaline" }),
    ],
    ["a route for a call", call("ems-called", { routes: ["iv"] })],
    ["a route that does not exist", drug({ routes: ["sc"] })],
    ["a repeated route", drug({ routes: ["iv", "iv"] })],
    [
      "a repeated dose",
      drug({
        doses: [
          { amount: 1, unit: "mg" },
          { amount: 1, unit: "mg" },
        ],
      }),
    ],
    ["a dose as text", drug({ doses: ["1 mg"] })],
    ["a dose of 0", drug({ doses: [{ amount: 0, unit: "mg" }] })],
    ["a dose over the largest amount", drug({ doses: [{ amount: 10_001, unit: "mg" }] })],
    ["a unit that does not exist", drug({ doses: [{ amount: 1, unit: "mmol" }] })],
    [
      "a strength over 100 %",
      drug({ doses: [{ amount: 50, unit: "ml", concentrationPercent: 101 }] }),
    ],
    [
      "a dose route the item does not have",
      drug({ routes: ["iv"], doses: [{ amount: 1, unit: "mg", route: "im" }] }),
    ],
    ["a drug that is paired", drug({ pairWith: "amiodarone" })],
    ["a call paired with itself", call("ems-called", { pairWith: "ems-called" })],
    ["an id that is not kebab-case", drug({ id: "Adrenaline" })],
    ["an unknown field", drug({ points: 1 })],
    ["the medication id the catalogue no longer has", drug({ medicationId: "adrenaline" })],
  ])("rejects %s", (_label, value) => {
    expect(itemOk(value)).toBe(false);
  });
});

describe("EventCatalogueSchema", () => {
  const items = [call("ems-called", { pairWith: "ems-arrived" }), call("ems-arrived"), drug()];

  it("accepts a catalogue with unique ids and a pair that resolves", () => {
    expect(catalogueOk({ id: "builtin", version: 1, items })).toBe(true);
  });

  it.each([
    ["no items", { id: "builtin", version: 1, items: [] }],
    ["a duplicate id", { id: "builtin", version: 1, items: [...items, drug()] }],
    ["a pair that does not resolve", { id: "builtin", version: 1, items: [items[0]] }],
    ["version 0", { id: "builtin", version: 0, items }],
    ["a fractional version", { id: "builtin", version: 1.5, items }],
    ["an id that is not kebab-case", { id: "Builtin", version: 1, items }],
    ["an unknown field", { id: "builtin", version: 1, items, extra: true }],
  ])("rejects %s", (_label, value) => {
    expect(catalogueOk(value)).toBe(false);
  });
});
