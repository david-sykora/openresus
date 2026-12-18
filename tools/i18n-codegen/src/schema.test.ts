import { describe, expect, it } from "vitest";

import { parseCatalogueFile } from "./schema.js";

const PATH = "packages/i18n/locales/en/common.json";

describe("parseCatalogueFile", () => {
  it("accepts nested objects of strings", () => {
    const parsed = parseCatalogueFile(PATH, '{"app":{"name":"OpenResus"},"top":"text"}');
    expect(parsed).toEqual({ kind: "ok", tree: { app: { name: "OpenResus" }, top: "text" } });
  });

  it("reports invalid JSON as a problem", () => {
    const parsed = parseCatalogueFile(PATH, "{");
    expect(parsed.kind).toBe("invalid");
    if (parsed.kind === "invalid") {
      expect(parsed.problems[0]?.path).toBe(PATH);
      expect(parsed.problems[0]?.message).toContain("is not valid JSON");
    }
  });

  it("rejects a root that is not an object", () => {
    expect(parseCatalogueFile(PATH, '["a"]').kind).toBe("invalid");
    expect(parseCatalogueFile(PATH, '"a"').kind).toBe("invalid");
    expect(parseCatalogueFile(PATH, "null").kind).toBe("invalid");
  });

  it("rejects values that are neither strings nor objects, with their location", () => {
    const parsed = parseCatalogueFile(PATH, '{"a":{"b":1}}');
    expect(parsed.kind).toBe("invalid");
    if (parsed.kind === "invalid") {
      expect(parsed.problems.map((problem) => problem.message).join("\n")).toContain("a.b");
    }
  });

  it("rejects arrays inside the tree", () => {
    expect(parseCatalogueFile(PATH, '{"a":["x"]}').kind).toBe("invalid");
  });

  it("rejects keys that are empty or contain a dot", () => {
    expect(parseCatalogueFile(PATH, '{"":"x"}').kind).toBe("invalid");
    expect(parseCatalogueFile(PATH, '{"a.b":"x"}').kind).toBe("invalid");
    expect(parseCatalogueFile(PATH, '{"a":{"b.c":"x"}}').kind).toBe("invalid");
  });

  it("rejects the __proto__ key", () => {
    expect(parseCatalogueFile(PATH, '{"__proto__":"x"}').kind).toBe("invalid");
  });
});
