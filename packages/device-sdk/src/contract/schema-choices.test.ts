import { describe, expect, it } from "vitest";
import { z } from "zod";

import { schemaAt, schemaChoiceValues, schemaLeafPaths } from "./schema-choices.js";

const Profile = z.strictObject({
  mode: z.enum(["manual", "aed"]),
  limit: z.number().min(0).max(10).nullable(),
  nested: z.strictObject({
    lead: z.union([z.literal("paddles"), z.literal("II")]),
  }),
  notes: z.array(z.string()),
});

describe("schema choices", () => {
  it("lists the closed choices of an enum or a union and drops null", () => {
    expect(schemaChoiceValues(Profile, "mode")).toEqual(["manual", "aed"]);
    expect(schemaChoiceValues(Profile, "nested.lead")).toEqual(["paddles", "II"]);
    expect(schemaChoiceValues(Profile, "limit")).toEqual([]);
    expect(schemaChoiceValues(Profile, "notes")).toEqual([]);
    expect(schemaChoiceValues(Profile, "missing")).toEqual([]);
  });

  it("walks objects and treats every other schema as one leaf", () => {
    expect(schemaLeafPaths(Profile)).toEqual(["limit", "mode", "nested.lead", "notes"]);
    expect(schemaAt(Profile, "nested.lead")?.type).toBe("union");
    expect(schemaAt(Profile, "missing")).toBeUndefined();
  });
});
