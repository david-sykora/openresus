import { describe, expect, it } from "vitest";

import {
  ChecklistCategorySchema,
  ChecklistDeadlineSchema,
  ChecklistItemSchema,
  ChecklistMatcherSchema,
  ChecklistSchema,
  MAX_CHECKLIST_CATEGORIES,
  MAX_CHECKLIST_ITEMS,
  PayloadFieldPathSchema,
} from "./checklist.js";
import { EVENT_LOG_ENTRY_TYPES } from "./event-log.js";

function item(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { id, category: "airway", label: { en: "Criterion" }, ...overrides };
}

function category(id: string): Record<string, unknown> {
  return { id, label: { en: `Category ${id}` } };
}

function checklist(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "scenario:als-adult:v1",
    version: 1,
    title: { en: "Checklist" },
    categories: [category("airway")],
    items: [item("head-tilt")],
    ...overrides,
  };
}

function ok(value: unknown): boolean {
  return ChecklistSchema.safeParse(value).success;
}

describe("ChecklistSchema", () => {
  it("accepts a checklist with a matcher and a deadline", () => {
    expect(
      ok(
        checklist({
          categories: [category("airway"), category("circulation")],
          items: [
            item("head-tilt"),
            item("adrenaline", {
              category: "circulation",
              matcher: { entryType: "recordEvent", catalogueItemIds: ["adrenaline"] },
              deadline: { kind: "withinMs", ms: 300_000, from: "runStart" },
            }),
          ],
        }),
      ),
    ).toBe(true);
  });

  it.each([
    [0, false],
    [1, true],
    [MAX_CHECKLIST_CATEGORIES, true],
    [MAX_CHECKLIST_CATEGORIES + 1, false],
  ])("a checklist with %d categories is accepted: %s", (count, accepted) => {
    const categories = Array.from({ length: count }, (_value, index) =>
      category(`phase-${String(index)}`),
    );
    const items = count === 0 ? [] : [item("task-a", { category: "phase-0" })];

    expect(ok(checklist({ categories, items }))).toBe(accepted);
  });

  it.each([
    [1, true],
    [MAX_CHECKLIST_ITEMS, true],
    [MAX_CHECKLIST_ITEMS + 1, false],
  ])("a checklist with %d criteria is accepted: %s", (count, accepted) => {
    const items = Array.from({ length: count }, (_value, index) => item(`task-${String(index)}`));

    expect(ok(checklist({ items }))).toBe(accepted);
  });

  it("a checklist may have no criteria (a scenario without tasks)", () => {
    expect(ok(checklist({ items: [] }))).toBe(true);
  });

  it("a criterion can name any category of the list", () => {
    expect(
      ok(
        checklist({
          categories: [category("vf-first-cycle"), category("communication")],
          items: [item("roles", { category: "communication" })],
        }),
      ),
    ).toBe(true);
  });

  it("a category has a localized label and a kebab-case id", () => {
    expect(ChecklistCategorySchema.safeParse({ id: "rosc", label: { en: "ROSC" } }).success).toBe(
      true,
    );
    expect(
      ChecklistCategorySchema.safeParse({ id: "rosc", label: { en: "ROSC", cs: "ROSC" } }).success,
    ).toBe(true);
    for (const value of [
      { id: "ROSC", label: { en: "ROSC" } },
      { id: "rosc", label: { en: "" } },
      { id: "rosc", label: { cs: "ROSC" } },
      { id: "rosc", label: { en: "x".repeat(201) } },
      { id: "rosc", label: "ROSC" },
      { id: "rosc", label: { en: "ROSC" }, letter: "A" },
      { id: "rosc" },
    ]) {
      expect(ChecklistCategorySchema.safeParse(value).success).toBe(false);
    }
  });

  it.each([
    ["a repeated category id", { categories: [category("airway"), category("airway")] }],
    ["a repeated criterion id", { items: [item("head-tilt"), item("head-tilt")] }],
    ["a criterion of an unknown category", { items: [item("head-tilt", { category: "triage" })] }],
    ["no categories", { categories: [] }],
    ["the removed customCategories", { customCategories: [] }],
    ["version 0", { version: 0 }],
    ["an id that is not a checklist key", { id: "AlsAdult" }],
    ["a title that is not localized", { title: "Checklist" }],
    ["points on a criterion", { items: [item("head-tilt", { points: 3 })] }],
    ["a weight on the checklist", { weight: 2 }],
    ["a title key next to the title", { titleKey: "controlPanel.checklist.title" }],
  ])("rejects %s", (_label, override) => {
    expect(ok(checklist(override))).toBe(false);
  });

  it("a checklist needs a title", () => {
    expect(ok(checklist({ title: undefined }))).toBe(false);
  });

  it("SC-05 accepts the id of a compiled scenario only", () => {
    expect(ok(checklist({ id: "scenario:als-adult:v1" }))).toBe(true);
    expect(ok(checklist({ id: "als-adult" }))).toBe(false);
  });
});

describe("ChecklistItemSchema label", () => {
  const itemOk = (value: unknown): boolean => ChecklistItemSchema.safeParse(value).success;

  it("a criterion needs a localized label and takes no message key", () => {
    expect(itemOk({ id: "a", category: "b", label: { en: "Start CPR" } })).toBe(true);
    expect(itemOk({ id: "a", category: "b" })).toBe(false);
    expect(itemOk({ id: "a", category: "b", labelKey: "controlPanel.checklist.item" })).toBe(false);
  });

  it("a localized label needs an English text of 1 to 200 characters", () => {
    expect(itemOk({ id: "a", category: "b", label: { en: "x".repeat(200) } })).toBe(true);
    expect(itemOk({ id: "a", category: "b", label: { en: "x".repeat(201) } })).toBe(false);
    expect(itemOk({ id: "a", category: "b", label: { en: "" } })).toBe(false);
    expect(itemOk({ id: "a", category: "b", label: { cs: "Zahájit KPR" } })).toBe(false);
  });
});

describe("ChecklistMatcherSchema", () => {
  const matcherOk = (value: unknown): boolean => ChecklistMatcherSchema.safeParse(value).success;

  it("accepts an entry type alone and with every option", () => {
    expect(matcherOk({ entryType: "defibrillate" })).toBe(true);
    expect(matcherOk({ entryType: "defibrillate", nth: 1 })).toBe(true);
    expect(
      matcherOk({
        entryType: "recordEvent",
        catalogueItemIds: ["amiodarone"],
        payloadEquals: { doseText: "300 mg" },
      }),
    ).toBe(true);
    expect(
      matcherOk({ entryType: "setFlags", payloadEquals: { "flags.cprInProgress": true } }),
    ).toBe(true);
    expect(
      matcherOk({ entryType: "setAttachment", payloadEquals: { value: 1.5, attachment: "x" } }),
    ).toBe(true);
  });

  it("accepts every entry type of the event log and no other", () => {
    for (const entryType of EVENT_LOG_ENTRY_TYPES) {
      expect(matcherOk({ entryType })).toBe(true);
    }
    expect(matcherOk({ entryType: "recordevent" })).toBe(false);
    expect(matcherOk({ entryType: "" })).toBe(false);
    expect(matcherOk({ entryType: 3 })).toBe(false);
  });

  it.each([
    ["nth 0", { entryType: "defibrillate", nth: 0 }],
    ["a fractional nth", { entryType: "defibrillate", nth: 1.5 }],
    ["items for another entry type", { entryType: "setFlags", catalogueItemIds: ["adrenaline"] }],
    ["an empty item list", { entryType: "recordEvent", catalogueItemIds: [] }],
    ["an empty payloadEquals", { entryType: "setFlags", payloadEquals: {} }],
    ["a nested value", { entryType: "setFlags", payloadEquals: { flags: { cpr: true } } }],
    ["a null value", { entryType: "setFlags", payloadEquals: { value: null } }],
    ["a path with an empty segment", { entryType: "setFlags", payloadEquals: { "flags.": true } }],
    ["an extra field", { entryType: "setFlags", points: 1 }],
  ])("rejects %s", (_label, value) => {
    expect(matcherOk(value)).toBe(false);
  });

  it("SC-05 payloadAtLeast names 1 to 4 numeric fields", () => {
    const fields = (count: number): Record<string, number> =>
      Object.fromEntries(
        Array.from({ length: count }, (_value, index) => [`f${String(index)}`, index]),
      );

    expect(matcherOk({ entryType: "defibrillate", payloadAtLeast: { energyJ: 150 } })).toBe(true);
    expect(matcherOk({ entryType: "defibrillate", payloadAtLeast: fields(4) })).toBe(true);
    expect(matcherOk({ entryType: "defibrillate", payloadAtLeast: fields(5) })).toBe(false);
    expect(matcherOk({ entryType: "defibrillate", payloadAtLeast: {} })).toBe(false);
    expect(matcherOk({ entryType: "defibrillate", payloadAtLeast: { energyJ: "150" } })).toBe(
      false,
    );
    expect(
      matcherOk({
        entryType: "defibrillate",
        payloadEquals: { synchronized: true },
        payloadAtLeast: { energyJ: 150 },
      }),
    ).toBe(true);
  });

  it("accepts 8 items and 8 payload fields and rejects 9", () => {
    const ids = (count: number): string[] =>
      Array.from({ length: count }, (_value, index) => `item-${String.fromCharCode(97 + index)}`);
    const fields = (count: number): Record<string, number> =>
      Object.fromEntries(ids(count).map((_id, index) => [`f${String(index)}`, index]));

    expect(matcherOk({ entryType: "recordEvent", catalogueItemIds: ids(8) })).toBe(true);
    expect(matcherOk({ entryType: "recordEvent", catalogueItemIds: ids(9) })).toBe(false);
    expect(matcherOk({ entryType: "setFlags", payloadEquals: fields(8) })).toBe(true);
    expect(matcherOk({ entryType: "setFlags", payloadEquals: fields(9) })).toBe(false);
  });
});

describe("ChecklistDeadlineSchema and field paths", () => {
  it("accepts a time from the run start", () => {
    expect(
      ChecklistDeadlineSchema.safeParse({ kind: "withinMs", ms: 1, from: "runStart" }).success,
    ).toBe(true);
  });

  it("SC-05 accepts a time from the entry of a phase", () => {
    const deadline = {
      kind: "withinMs",
      ms: 60_000,
      from: "phaseEntry",
      phaseId: "vf-first-cycle",
    };

    expect(ChecklistDeadlineSchema.safeParse(deadline).success).toBe(true);
    expect(ChecklistDeadlineSchema.parse(deadline)).toEqual(deadline);
  });

  it.each([
    ["a phase deadline without a phase", { kind: "withinMs", ms: 5, from: "phaseEntry" }],
    [
      "a phase deadline with a bad phase",
      { kind: "withinMs", ms: 5, from: "phaseEntry", phaseId: "VF" },
    ],
    ["a run deadline with a phase", { kind: "withinMs", ms: 5, from: "runStart", phaseId: "vf" }],
    ["a time of 0", { kind: "withinMs", ms: 0, from: "runStart" }],
    ["a time above one day", { kind: "withinMs", ms: 86_400_001, from: "runStart" }],
    ["another origin", { kind: "withinMs", ms: 5, from: "cycleStart" }],
    ["a note", { kind: "note", textKey: "controlPanel.deadline.note" }],
    ["an unknown kind", { kind: "points", ms: 5 }],
  ])("rejects %s", (_label, value) => {
    expect(ChecklistDeadlineSchema.safeParse(value).success).toBe(false);
  });

  it.each(["value", "flags.cprInProgress", "a.b.c"])("accepts the field path %s", (path) => {
    expect(PayloadFieldPathSchema.safeParse(path).success).toBe(true);
  });

  it.each(["", ".a", "a.", "a..b", "1a", "a b", "a-b", "a".repeat(65)])(
    "rejects the field path %j",
    (path) => {
      expect(PayloadFieldPathSchema.safeParse(path).success).toBe(false);
    },
  );
});
