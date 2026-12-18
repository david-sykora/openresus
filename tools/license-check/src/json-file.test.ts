import { describe, expect, it } from "vitest";
import { z } from "zod";

import { LicenseCheckError } from "./errors.js";
import { parseJsonWithSchema } from "./json-file.js";

const schema = z.object({ items: z.array(z.string()) }).strict();

describe("parseJsonWithSchema", () => {
  it("returns the validated value", () => {
    expect(parseJsonWithSchema("a.json", '{"items":["x"]}', schema)).toEqual({ items: ["x"] });
  });

  it("rejects invalid JSON and names the source", () => {
    expect(() => parseJsonWithSchema("a.json", "{nope", schema)).toThrow(
      /^a\.json is not valid JSON/,
    );
  });

  it("rejects a schema mismatch and names the property", () => {
    expect(() => parseJsonWithSchema("a.json", '{"items":[1]}', schema)).toThrow(
      /a\.json does not match its schema: items\.0/,
    );
  });

  it("reports issues of the root value without a location", () => {
    expect(() => parseJsonWithSchema("a.json", "5", schema)).toThrow(LicenseCheckError);
    expect(() => parseJsonWithSchema("a.json", "5", schema)).toThrow(
      /schema: Invalid input: expected object/,
    );
  });
});
