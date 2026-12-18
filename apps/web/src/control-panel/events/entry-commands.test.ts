import { describe, expect, it } from "vitest";

import { EventCatalogueItemSchema, InstructorCommandSchema } from "@openresus/protocol";
import { BUILTIN_EVENT_CATALOGUE } from "@openresus/timeline";

import {
  MAX_DRUG_NAME_LENGTH,
  customDrugCommand,
  doseCommand,
  itemCommand,
  noteCommand,
} from "./entry-commands.js";

function item(id: string): (typeof BUILTIN_EVENT_CATALOGUE.items)[number] {
  const found = BUILTIN_EVENT_CATALOGUE.items.find((candidate) => candidate.id === id);
  if (found === undefined) {
    throw new Error(`No catalogue item ${id}`);
  }
  return found;
}

describe("entry commands", () => {
  it("builds a dose command the protocol accepts, with route and time", () => {
    const command = doseCommand(item("adrenaline"), "1 mg", "io", 12_000);

    expect(command).toEqual({
      type: "recordEvent",
      catalogueItemId: "adrenaline",
      doseText: "1 mg",
      route: "io",
      occurredAtMs: 12_000,
    });
    expect(InstructorCommandSchema.safeParse(command).success).toBe(true);
  });

  it("sends no route for an item that lists none", () => {
    const withoutRoutes = EventCatalogueItemSchema.parse({
      id: "oxygen",
      category: "drug",
      labelKey: "controlPanel.events.item.oxygen",
      doses: [],
      routes: [],
    });

    expect(doseCommand(withoutRoutes, "15 l/min", "iv", undefined)).toEqual({
      type: "recordEvent",
      catalogueItemId: "oxygen",
      doseText: "15 l/min",
    });
  });

  it("builds the other drug with its name as text and the dose only when there is one", () => {
    const other = item("other-drug");

    expect(customDrugCommand(other, "Ketamine", "", "iv", undefined)).toEqual({
      type: "recordEvent",
      catalogueItemId: "other-drug",
      text: "Ketamine",
      route: "iv",
    });
    const withDose = customDrugCommand(other, "Ketamine", "50 mg", "io", 5_000);
    expect(withDose).toMatchObject({ doseText: "50 mg", route: "io", occurredAtMs: 5_000 });
    expect(InstructorCommandSchema.safeParse(withDose).success).toBe(true);
  });

  it("accepts a name of 80 characters and the protocol takes it", () => {
    const name = "x".repeat(MAX_DRUG_NAME_LENGTH);

    expect(
      InstructorCommandSchema.safeParse(
        customDrugCommand(item("other-drug"), name, "", "iv", undefined),
      ).success,
    ).toBe(true);
  });

  it("builds an item command with the item alone", () => {
    expect(itemCommand(item("rosc"), undefined)).toEqual({
      type: "recordEvent",
      catalogueItemId: "rosc",
    });
    expect(itemCommand(item("rosc"), 0)).toMatchObject({ occurredAtMs: 0 });
  });

  it("builds a note command with the text alone", () => {
    const command = noteCommand("The leader did not assign roles", 3_000);

    expect(command).toEqual({
      type: "recordEvent",
      text: "The leader did not assign roles",
      occurredAtMs: 3_000,
    });
    expect(InstructorCommandSchema.safeParse(command).success).toBe(true);
  });

  it("refuses a negative time instead of sending it", () => {
    expect(() => itemCommand(item("rosc"), -1)).toThrow();
  });
});
