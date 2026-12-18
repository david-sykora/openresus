import { describe, expect, it } from "vitest";

import { writePath } from "./profile-path.js";
import {
  changedPaths,
  matchesQuery,
  normaliseSearch,
  summariseGroups,
  visibleSections,
} from "./setup-form-model.js";

import type { JsonValue } from "./json-value.js";
import type { FormField, VisibilityInput } from "./setup-form-model.js";

function field(path: string, frequency: FormField["frequency"]): FormField {
  return {
    path,
    group: path.split(".")[0] ?? path,
    control: "toggle",
    labelKey: "common.app.name",
    frequency,
    applies: "nextPowerOn",
    requirementId: "X-SET-001",
  };
}

const FIELDS: readonly FormField[] = [
  field("manual.manualAccess", "common"),
  field("manual.syncAfterShock", "rare"),
  field("alarms.alarmVolume", "common"),
  field("alarms.alarmsAtPowerOn", "rare"),
  field("printer.ecgMode", "rare"),
];

const TEXTS: Readonly<Record<string, readonly string[]>> = {
  "manual.manualAccess": ["Přístup k manuálnímu režimu", "Jak se vstoupí"],
  "manual.syncAfterShock": ["Synchronizace po výboji"],
  "alarms.alarmVolume": ["Hlasitost", "Hlasitost alarmů"],
  "alarms.alarmsAtPowerOn": ["Alarmy po zapnutí"],
  "printer.ecgMode": ["Režim EKG tiskárny"],
};

function textsOf(candidate: FormField): readonly string[] {
  return TEXTS[candidate.path] ?? [];
}

function input(overrides: Partial<VisibilityInput>): VisibilityInput {
  return {
    fields: FIELDS,
    selected: "manual",
    query: "",
    textsOf,
    ...overrides,
  };
}

function paths(sections: ReturnType<typeof visibleSections>): string[] {
  return sections.flatMap((section) => section.fields.map((candidate) => candidate.path));
}

describe("setup form model", () => {
  it("lists the groups in descriptor order with counts and no Common group", () => {
    const summaries = summariseGroups(
      FIELDS,
      new Set(["manual.syncAfterShock", "alarms.alarmVolume"]),
    );
    expect(summaries.map((entry) => entry.id)).toEqual(["manual", "alarms", "printer"]);
    expect(summaries.map((entry) => entry.fieldCount)).toEqual([2, 2, 1]);
    expect(summaries.map((entry) => entry.changeCount)).toEqual([1, 1, 0]);
    expect(summariseGroups([], new Set())).toEqual([]);
  });

  it("finds the fields a draft changes against its profile", () => {
    const base: JsonValue = { manual: { manualAccess: "manualDirect", syncAfterShock: false } };
    const draft = writePath(base, "manual.manualAccess", "aedDirect");
    expect([...changedPaths(FIELDS, draft, base)]).toEqual(["manual.manualAccess"]);
    expect(changedPaths(FIELDS, base, base).size).toBe(0);
  });

  it("shows every field of the selected group, whatever its frequency", () => {
    expect(paths(visibleSections(input({ selected: "manual" })))).toEqual([
      "manual.manualAccess",
      "manual.syncAfterShock",
    ]);
    expect(paths(visibleSections(input({ selected: "alarms" })))).toEqual([
      "alarms.alarmVolume",
      "alarms.alarmsAtPowerOn",
    ]);
    expect(paths(visibleSections(input({ selected: "printer" })))).toEqual(["printer.ecgMode"]);
    expect(paths(visibleSections(input({ selected: "unknown" })))).toEqual([]);
  });

  it("search ignores case and diacritics and looks across all groups, results grouped", () => {
    expect(paths(visibleSections(input({ query: "hlasitost" })))).toEqual(["alarms.alarmVolume"]);
    expect(paths(visibleSections(input({ query: "HLASITOST" })))).toEqual(["alarms.alarmVolume"]);
    expect(paths(visibleSections(input({ query: "manualni", selected: "printer" })))).toEqual([
      "manual.manualAccess",
    ]);
    const sections = visibleSections(input({ query: "alarm", selected: "printer" }));
    expect(sections.map((section) => section.group)).toEqual(["alarms"]);
    expect(paths(sections)).toEqual(["alarms.alarmVolume", "alarms.alarmsAtPowerOn"]);
  });

  it("search finds hints too and needs every word", () => {
    expect(paths(visibleSections(input({ query: "vstoupi" })))).toEqual(["manual.manualAccess"]);
    expect(paths(visibleSections(input({ query: "alarm zapnuti" })))).toEqual([
      "alarms.alarmsAtPowerOn",
    ]);
    expect(paths(visibleSections(input({ query: "alarm zapnuti" })))).not.toContain(
      "alarms.alarmVolume",
    );
    expect(paths(visibleSections(input({ query: "  " })))).toEqual([
      "manual.manualAccess",
      "manual.syncAfterShock",
    ]);
  });

  it("normalises text for a search", () => {
    expect(normaliseSearch("Manuální Režim")).toBe("manualni rezim");
    expect(matchesQuery(["Hlasitost"], "hlasitost")).toBe(true);
    expect(matchesQuery(["Hlasitost"], "tichost")).toBe(false);
    expect(matchesQuery([], "")).toBe(true);
  });
});
