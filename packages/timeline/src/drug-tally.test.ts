import { describe, expect, it } from "vitest";

import { EventCatalogueSchema } from "@openresus/protocol";

import { BUILTIN_EVENT_CATALOGUE } from "./builtin-event-catalogue.js";
import { drugTally } from "./drug-tally.js";
import { entry, shockEntry } from "./entry-fixtures.test-support.js";
import { foldTimeline } from "./fold-timeline.js";

import type { DrugTallyRow } from "./timeline-types.js";

function row(rows: readonly DrugTallyRow[], id: string): DrugTallyRow | undefined {
  return rows.find((candidate) => candidate.catalogueItemId === id);
}

describe("drugTally", () => {
  it("returns one row per drug of the catalogue, with 0 and no time for a drug not given", () => {
    const rows = drugTally([], BUILTIN_EVENT_CATALOGUE);

    expect(rows.map((candidate) => candidate.catalogueItemId)).toEqual([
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
    expect(rows.every((candidate) => candidate.count === 0 && candidate.lastTimeMs === null)).toBe(
      true,
    );
  });

  it("counts the entries of a drug and gives the effective time of the latest", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", { catalogueItemId: "adrenaline", doseText: "1 mg" }),
      entry(2, "recordEvent", { catalogueItemId: "adrenaline", occurredAtMs: 9000 }),
      entry(3, "recordEvent", { catalogueItemId: "adrenaline" }),
      entry(4, "recordEvent", { catalogueItemId: "amiodarone", doseText: "300 mg" }),
    ]);
    const rows = drugTally(items, BUILTIN_EVENT_CATALOGUE);

    expect(row(rows, "adrenaline")).toEqual({
      catalogueItemId: "adrenaline",
      count: 3,
      lastTimeMs: 9000,
    });
    expect(row(rows, "amiodarone")?.count).toBe(1);
    expect(row(rows, "amiodarone")?.lastTimeMs).toBe(4000);
  });

  it("leaves out a retracted entry and uses the amended time", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", { catalogueItemId: "adrenaline" }),
      entry(2, "recordEvent", { catalogueItemId: "adrenaline" }),
      entry(3, "recordEvent", { catalogueItemId: "adrenaline" }),
      entry(4, "retractEvent", { targetSeq: 3 }),
      entry(5, "amendEvent", { targetSeq: 1, occurredAtMs: 20_000 }),
    ]);

    expect(row(drugTally(items, BUILTIN_EVENT_CATALOGUE), "adrenaline")).toEqual({
      catalogueItemId: "adrenaline",
      count: 2,
      lastTimeMs: 20_000,
    });
  });

  it("counts a drug of which every entry is retracted as not given", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", { catalogueItemId: "atropine" }),
      entry(2, "retractEvent", { targetSeq: 1 }),
    ]);

    expect(row(drugTally(items, BUILTIN_EVENT_CATALOGUE), "atropine")).toEqual({
      catalogueItemId: "atropine",
      count: 0,
      lastTimeMs: null,
    });
  });

  it("counts no call, procedure, free note or device entry", () => {
    const items = foldTimeline([
      entry(1, "recordEvent", { catalogueItemId: "intubation" }),
      entry(2, "recordEvent", { catalogueItemId: "ems-called" }),
      entry(3, "recordEvent", { text: "adrenaline" }),
      shockEntry(4),
    ]);

    expect(
      drugTally(items, BUILTIN_EVENT_CATALOGUE).every((candidate) => candidate.count === 0),
    ).toBe(true);
  });

  it("counts only the drugs of the catalogue it is given", () => {
    const catalogue = EventCatalogueSchema.parse({
      id: "small",
      version: 1,
      items: [
        {
          id: "heparin",
          category: "drug",
          labelKey: "controlPanel.events.item.heparin",
          doses: [],
          routes: [],
        },
        {
          id: "rosc",
          category: "state",
          labelKey: "controlPanel.events.item.rosc",
          doses: [],
          routes: [],
        },
      ],
    });
    const items = foldTimeline([
      entry(1, "recordEvent", { catalogueItemId: "heparin" }),
      entry(2, "recordEvent", { catalogueItemId: "adrenaline" }),
      entry(3, "recordEvent", { catalogueItemId: "rosc" }),
    ]);

    expect(drugTally(items, catalogue)).toEqual([
      { catalogueItemId: "heparin", count: 1, lastTimeMs: 1000 },
    ]);
  });
});
