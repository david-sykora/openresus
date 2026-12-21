import { describe, expect, it } from "vitest";
import { z } from "zod";

import {
  MAX_CHECKLIST_ITEMS,
  MAX_IMPORT_PROBLEMS,
  MAX_SCENARIO_IMPORT_BYTES,
  NUMERIC_VITAL_SHAPE,
} from "@openresus/protocol";
import {
  MAX_LIST_ITEMS,
  MAX_YAML_DEPTH,
  MAX_YAML_TOKENS,
  SCENARIO_CATEGORIES,
  ScenarioFileSchema,
} from "@openresus/scenario-engine/authoring";

import { buildModel } from "./scenario-format-model.js";
import { renderReference } from "./scenario-format-render.js";
import { FORMAT_LIMITS, FORMAT_SOURCES } from "./scenario-format-sources.js";

import type { ReferenceInput, RhythmRow } from "./scenario-format-render.js";

const FIXED_RHYTHMS: readonly RhythmRow[] = [
  { id: "sinus", name: "Sinus rhythm", perfusing: true, defaultRateBpm: 80 },
  { id: "asystole", name: "Asystole", perfusing: false, defaultRateBpm: null },
];

const MODE = z.enum(["auto", "ask"]);

/** A small schema with every kind of field the tables describe, so a change of a rule shows in the text. */
const FIXED_SOURCES: ReferenceInput["sources"] = [
  {
    kind: "object",
    title: "Sample",
    purpose: "a sample map",
    schema: z
      .strictObject({
        id: z.string().min(1).max(8),
        count: z.int().min(1).max(9).optional(),
        weight: z.number().positive().max(10).optional(),
        mode: MODE.default("auto"),
        flags: z.array(z.boolean()).max(3),
        both: z.union([z.literal("all"), z.array(z.string().max(4)).min(1)]),
        empty: z.strictObject({}).default({}),
      })
      .refine((sample) => sample.count !== 3, { message: "a sample is never three" }),
  },
  {
    kind: "union",
    title: "Shape",
    purpose: "a shape",
    discriminator: "kind",
    schema: z.discriminatedUnion("kind", [
      z.strictObject({ kind: z.literal("dot") }),
      z.strictObject({ kind: z.literal("line"), length: z.number().min(1) }),
    ]),
    options: [
      z.strictObject({ kind: z.literal("dot") }),
      z.strictObject({ kind: z.literal("line"), length: z.number().min(1) }),
    ],
  },
];

const FIXED_INPUT: ReferenceInput = {
  sources: FIXED_SOURCES,
  rhythms: FIXED_RHYTHMS,
  limits: [{ limit: "Size", value: "1 KiB", appliesTo: "the file" }],
  examples: [{ title: "Tiny example", purpose: "the smallest file", text: "a: 1\n" }],
};

describe("renderReference of a fixed schema and catalogue", () => {
  const text = renderReference(FIXED_INPUT);

  it("SI-17 writes a table with one row per field: type, requirement with its default, values and limits", () => {
    expect(text).toContain("### Sample\n\nA sample map.\n");
    expect(text).toContain("| `id` | text | required | 1 to 8 characters |");
    expect(text).toContain("| `count` | whole number | optional | 1 to 9 |");
    expect(text).toContain("| `weight` | number | optional | above 0, at most 10 |");
    expect(text).toContain("| `mode` | text | optional, default `auto` | one of `auto`, `ask` |");
    expect(text).toContain("| `flags` | list | required | 0 to 3 items; each: true or false |");
    expect(text).toContain(
      "| `both` | text or list | required | exactly `all`; or at least 1 item; each: at most 4 characters |",
    );
    expect(text).toContain("| `empty` | map | optional, default `{}` | an empty map `{}` |");
  });

  it("SI-17 writes the rule of a refinement in words", () => {
    expect(text).toContain("Rules:\n\n- A sample is never three.");
  });

  it("SI-17 writes one table for every member of a union and an overview that links to them", () => {
    expect(text).toContain(
      "### Shape\n\nA shape. The field `kind` decides which of these maps it is:",
    );
    expect(text).toContain("- [Shape with kind dot](#shape-with-kind-dot)");
    expect(text).toContain("#### Shape with kind line");
    expect(text).toContain("| `length` | number | required | at least 1 |");
  });

  it("SI-18 lists the rhythm ids with their English names, pulse and default rate", () => {
    expect(text).toContain("| `sinus` | Sinus rhythm | yes | 80 |");
    expect(text).toContain("| `asystole` | Asystole | no | none |");
  });

  it("SI-18 lists the limits outside the schema and embeds the examples as they are", () => {
    expect(text).toContain("| Size | 1 KiB | the file |");
    expect(text).toContain("## Tiny example\n\nThe smallest file.\n\n```yaml\na: 1\n```");
  });
});

describe("renderReference of the format of this repository", () => {
  const input: ReferenceInput = {
    sources: FORMAT_SOURCES,
    rhythms: FIXED_RHYTHMS,
    limits: FORMAT_LIMITS,
    examples: [],
  };
  const text = renderReference(input);
  const model = buildModel(FORMAT_SOURCES);

  it("SI-17 has a table for the top level, the patient, a phase, a task, the extra tasks, the transitions, the matchers, the conditions, a finding and a text", () => {
    expect(model.tables.map((table) => table.title)).toEqual([
      "Top level",
      "Patient",
      "Phase",
      "Phase patient",
      "Task",
      "Extra-task group",
      "Extra task",
      "Transition with source monitor",
      "Transition with source task",
      "Transition with source patient",
      "Transition with source time",
      "Transition with source instructor",
      "Matcher with type defibrillate",
      "Matcher with type syncChanged",
      "Matcher with type pacingCaptured",
      "Matcher with type twelveLeadAcquired",
      "Matcher with type analysisStarted",
      "Task condition",
      "Patient condition",
      "Time condition",
      "Finding",
      "Text",
      "Vitals",
      "Paced vitals",
    ]);
  });

  it("SI-17 has a row for every field of the top level, in the order of the schema", () => {
    const top = model.tables.find((table) => table.title === "Top level");

    expect(Object.keys(top?.node.properties ?? {})).toEqual(Object.keys(ScenarioFileSchema.shape));
    for (const field of Object.keys(ScenarioFileSchema.shape)) {
      expect(text).toContain(`| \`${field}\` |`);
    }
  });

  it("SI-17 names every allowed value of every enum and literal", () => {
    expect(text).toContain("| `schemaVersion` | number | required | exactly `1` |");
    for (const category of SCENARIO_CATEGORIES) {
      expect(text).toContain(`\`${category}\``);
    }
    expect(text).toContain("one of `adult`, `child`, `newborn`");
    expect(text).toContain("one of `male`, `female`");
    expect(text).toContain(
      "| `transitionMode` | text | optional, default `auto` | one of `auto`, `ask`",
    );
    expect(text).toContain("one of `stable`, `unstable`");
  });

  it("SI-17 says where a field holds another map or a union", () => {
    expect(text).toContain("| `patient` | map | required | see [Patient](#patient)");
    expect(text).toContain("| `title` | text | required | see [Text](#text)");
    expect(text).toContain("| `condition` | map | required | see [Matcher](#matcher)");
    expect(text).toContain("each: see [Task](#task)");
  });

  it("SI-17 writes the rules the schema states in words", () => {
    expect(text).toContain("- A shock matcher has one energy field at most.");
    expect(text).toContain("- A patient condition has exactly one of below and above.");
  });

  it("SI-18 lists every numeric vital with the range of its schema", () => {
    for (const [name, schema] of Object.entries(NUMERIC_VITAL_SHAPE)) {
      const { minimum, maximum } = z.toJSONSchema(schema);
      expect(text).toContain(
        `| \`${name}\` | number | optional | ${String(minimum)} to ${String(maximum)}`,
      );
    }
  });

  it("SI-18 takes the limits from the modules that hold them", () => {
    const values = new Map(FORMAT_LIMITS.map((limit) => [limit.limit, limit.value]));

    expect(values.get("Tasks in the file")).toBe(String(MAX_CHECKLIST_ITEMS));
    expect(values.get("Size of the file")).toBe(`${String(MAX_SCENARIO_IMPORT_BYTES / 1024)} KiB`);
    expect(values.get("Tokens of the YAML text")).toBe(String(MAX_YAML_TOKENS));
    expect(values.get("Nesting")).toBe(String(MAX_YAML_DEPTH));
    expect(values.get("Items in a list")).toBe(String(MAX_LIST_ITEMS));
    expect(values.get("Problems listed")).toBe(String(MAX_IMPORT_PROBLEMS));
    expect(text).toContain("| Tasks in the file | 160 |");
  });
});
