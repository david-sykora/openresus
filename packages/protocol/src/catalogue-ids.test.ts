import { describe, expect, expectTypeOf, it } from "vitest";

import {
  CatalogueItemIdSchema,
  ChecklistCategoryIdSchema,
  ChecklistIdSchema,
  CriterionIdSchema,
  EventCatalogueIdSchema,
  GeneratorIdSchema,
  MAX_CATALOGUE_KEY_LENGTH,
  MAX_CHECKLIST_KEY_LENGTH,
  PhaseIdSchema,
  PresetIdSchema,
  RhythmIdSchema,
  ScenarioIdSchema,
  SetupProfileIdSchema,
} from "./catalogue-ids.js";

import type { CatalogueItemId, GeneratorId, RhythmId } from "./catalogue-ids.js";

const SCHEMAS = [
  ["RhythmIdSchema", RhythmIdSchema],
  ["GeneratorIdSchema", GeneratorIdSchema],
  ["PresetIdSchema", PresetIdSchema],
  ["ScenarioIdSchema", ScenarioIdSchema],
  ["PhaseIdSchema", PhaseIdSchema],
  ["SetupProfileIdSchema", SetupProfileIdSchema],
  ["CatalogueItemIdSchema", CatalogueItemIdSchema],
  ["EventCatalogueIdSchema", EventCatalogueIdSchema],
  ["CriterionIdSchema", CriterionIdSchema],
  ["ChecklistCategoryIdSchema", ChecklistCategoryIdSchema],
] as const;

describe.each(SCHEMAS)("%s", (_name, schema) => {
  it.each(["sinus", "sinus-rhythm", "vf-coarse", "mobitz-2", "a1", "a", "torsades-de-pointes"])(
    "accepts the kebab-case key %s",
    (key) => {
      expect(schema.parse(key)).toBe(key);
    },
  );

  it.each([
    "",
    "Sinus",
    "sinus_rhythm",
    "sinusRhythm",
    "sinus rhythm",
    "-sinus",
    "sinus-",
    "sinus--rhythm",
    "1sinus",
    "sinus.rhythm",
    "sinus/../x",
    "síñus",
  ])("rejects the key %j", (key) => {
    expect(schema.safeParse(key).success).toBe(false);
  });

  it.each([1, null, undefined, {}, ["sinus"]])("rejects the non-string %j", (value) => {
    expect(schema.safeParse(value).success).toBe(false);
  });

  it("accepts a key of the maximum length and rejects one character more", () => {
    expect(schema.safeParse("a".repeat(MAX_CATALOGUE_KEY_LENGTH)).success).toBe(true);
    expect(schema.safeParse("a".repeat(MAX_CATALOGUE_KEY_LENGTH + 1)).success).toBe(false);
  });
});

describe("catalogue key types", () => {
  it("keys of different catalogues are distinct branded types", () => {
    expectTypeOf<RhythmId>().not.toEqualTypeOf<GeneratorId>();
    expectTypeOf<RhythmId>().toExtend<string>();
  });

  it("a catalogue item key is a branded type of its own", () => {
    expectTypeOf<CatalogueItemId>().not.toEqualTypeOf<RhythmId>();
    expectTypeOf<CatalogueItemId>().toExtend<string>();
  });
});

describe("ChecklistIdSchema compiled scenarios", () => {
  it.each(["scenario:als-adult:v1", "scenario:a:v12", "scenario:tachycardia-with-pulse:v999999"])(
    "accepts the id of a compiled scenario %s",
    (id) => {
      expect(ChecklistIdSchema.parse(id)).toBe(id);
    },
  );

  it.each([
    "als-adult",
    "",
    "scenario:als-adult",
    "scenario:als-adult:v0",
    "scenario:als-adult:v01",
    "scenario:als-adult:v1000000",
    "scenario::v1",
    "scenario:Als:v1",
    "scenario:als--adult:v1",
    "scenario:als-adult-:v1",
    "scenario:als-adult:v1:x",
    "scenarios:als-adult:v1",
    "scenario:1a:v1",
    "scenario:als-adult:V1",
  ])("rejects the id %j", (id) => {
    expect(ChecklistIdSchema.safeParse(id).success).toBe(false);
  });

  it("limits the key to the maximum length", () => {
    const longest = `scenario:${"a".repeat(MAX_CATALOGUE_KEY_LENGTH)}:v999999`;

    expect(longest.length).toBeLessThanOrEqual(MAX_CHECKLIST_KEY_LENGTH);
    expect(ChecklistIdSchema.safeParse(longest).success).toBe(true);
    expect(
      ChecklistIdSchema.safeParse(`scenario:${"a".repeat(MAX_CATALOGUE_KEY_LENGTH + 1)}:v1`)
        .success,
    ).toBe(false);
  });
});
