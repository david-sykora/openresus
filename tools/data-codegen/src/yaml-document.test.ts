import { describe, expect, it } from "vitest";

import { parseYamlDocument } from "./yaml-document.js";

describe("parseYamlDocument", () => {
  it("reads a YAML map", () => {
    expect(parseYamlDocument("id: a\nlist: [1, 2]\n", "x.yaml")).toEqual({
      value: { id: "a", list: [1, 2] },
    });
  });

  it("reads an empty file as null", () => {
    expect(parseYamlDocument("", "x.yaml")).toEqual({ value: null });
  });

  it.each([
    ["a syntax error", "a: [1, 2\n"],
    ["a key used twice", "a: 1\na: 2\n"],
    ["an unknown tag", "a: !custom 1\n"],
  ])("reports %s with the path of the file", (_label, text) => {
    const result = parseYamlDocument(text, "scenarios/x.yaml");

    expect("problem" in result ? result.problem : "").toMatch(
      /^scenarios\/x\.yaml: invalid YAML: /u,
    );
  });
});
