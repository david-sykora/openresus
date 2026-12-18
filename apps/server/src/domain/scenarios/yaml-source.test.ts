import { describe, expect, it } from "vitest";

import { MAX_YAML_DEPTH, MAX_YAML_TOKENS, readYamlSource } from "./yaml-source.js";

function problemOf(source: string): unknown {
  const read = readYamlSource(source);
  return read.kind === "problem" ? read.problem : undefined;
}

describe("readYamlSource", () => {
  it("SI-02 reads a map with the core schema: numbers, booleans and null, and a date stays text", () => {
    expect(readYamlSource("a: 1\nb: [true, null]\nc: 2020-01-01\nd: yes\n")).toEqual({
      kind: "value",
      value: { a: 1, b: [true, null], c: "2020-01-01", d: "yes" },
    });
  });

  it("SI-02 refuses any alias at its place, also one of an empty map or of a map around it; an anchor alone is read", () => {
    const refused = (line: number, column: number): unknown => ({
      code: "yaml",
      path: "",
      params: { yamlCode: "ALIAS_NOT_ALLOWED" },
      line,
      column,
    });

    expect(problemOf("base: &x [1]\nuses: [*x]\n")).toEqual(refused(2, 8));
    expect(problemOf("base: &x {}\nuses: [1, *x]\n")).toEqual(refused(2, 11));
    expect(problemOf("a: &x\n  b: *x\n")).toEqual(refused(2, 6));
    expect(problemOf("base: &x a\n*x : 1\n")).toEqual(refused(2, 1));
    expect(readYamlSource("base: &x [1]\n")).toEqual({ kind: "value", value: { base: [1] } });
  });

  it("SI-02 gives the 1-based line and column of an error and no path", () => {
    expect(problemOf("a: 1\nb: 2\nb: 3\n")).toEqual({
      code: "yaml",
      path: "",
      params: { yamlCode: "DUPLICATE_KEY" },
      line: 3,
      column: 1,
    });
  });

  it.each([
    ["in a flow map", "a: {x: 1, y: 2, x: 3}\n", 1, 17],
    ["in a map of a list", "a:\n  - x: 1\n    y: 2\n    x: 3\n", 4, 5],
    ["quoted and plain", "a: 1\n'a': 2\n", 2, 1],
    ["after a key without a value", "a:\na: 1\n", 2, 1],
    ["before another error", "a: 1\na: 2\nb: [1\n", 2, 1],
  ])("SI-02 refuses a repeated key %s at the second key", (_name, source, line, column) => {
    expect(problemOf(source)).toMatchObject({
      params: { yamlCode: "DUPLICATE_KEY" },
      line,
      column,
    });
  });

  it("SI-02 the same key in two maps is no repetition, and __proto__ is a key like any other", () => {
    expect(readYamlSource("a: { x: 1 }\nb: { x: 1 }\n").kind).toBe("value");

    const read = readYamlSource("__proto__: { x: 1 }\n");

    expect(JSON.stringify(read)).toBe('{"kind":"value","value":{"__proto__":{"x":1}}}');
  });

  it("SI-02 an error before a repeated key is reported first", () => {
    expect(problemOf("a: @x\nb: 1\nb: 2\n")).toMatchObject({
      params: { yamlCode: "BAD_SCALAR_START" },
      line: 1,
    });
  });

  it.each(["? [a, b]\n: 1\n", "? { a: 1 }\n: 1\n"])(
    "SI-02 refuses the key %j, which is no text",
    (source) => {
      expect(problemOf(source)).toMatchObject({ params: { yamlCode: "NON_STRING_KEY" }, line: 1 });
    },
  );

  it.each(["!!set { a }", "!!omap [a: 1]", "!!binary aGk=", "!!timestamp 2020-01-01"])(
    "SI-02 refuses %s: a tag outside the core schema",
    (value) => {
      expect(problemOf(`a: ${value}\n`)).toMatchObject({
        params: { yamlCode: "TAG_RESOLVE_FAILED" },
      });
    },
  );

  it("SI-02 refuses a custom tag, as the warning of the library is a problem too", () => {
    expect(problemOf("a: !custom 1\n")).toMatchObject({
      params: { yamlCode: "TAG_RESOLVE_FAILED" },
      line: 1,
      column: 4,
    });
  });

  it("SI-02 refuses two documents at the separator of the second one", () => {
    expect(problemOf("a: 1\n---\nb: 2\n")).toMatchObject({
      params: { yamlCode: "MULTIPLE_DOCUMENTS" },
      line: 2,
      column: 1,
    });
  });

  it.each([
    ["", "EMPTY_DOCUMENT"],
    ["   \n# only a comment\n", "EMPTY_DOCUMENT"],
    ["- 1\n- 2\n", "ROOT_NOT_MAP"],
    ["text\n", "ROOT_NOT_MAP"],
    ["[1, 2]\n", "ROOT_NOT_MAP"],
  ])("SI-02 %j is refused as %s", (source, yamlCode) => {
    expect(problemOf(source)).toMatchObject({ code: "yaml", params: { yamlCode } });
  });

  it("SI-02 a text nested far too deeply is a problem, not a thrown error", () => {
    expect(problemOf("[".repeat(200_000))).toMatchObject({ code: "yaml" });
  });

  it("SI-02 reads a text of almost 30 000 tokens and refuses one with a few more", () => {
    // A comment line is 2 tokens, the rest of the text fewer than 10.
    const textOf = (comments: number): string => `a: 1\n${"#\n".repeat(comments)}`;
    const half = MAX_YAML_TOKENS / 2;

    expect(readYamlSource(textOf(half - 5)).kind).toBe("value");
    expect(problemOf(textOf(half + 5))).toMatchObject({
      code: "yaml",
      params: { yamlCode: "TOO_MANY_TOKENS" },
    });
  });

  it("SI-02 reads a text nested almost to the limit and refuses a deeper one at the place where it gets too deep", () => {
    const nested = (depth: number): string => `a: ${"[".repeat(depth)}${"]".repeat(depth)}\n`;

    expect(readYamlSource(nested(MAX_YAML_DEPTH - 3)).kind).toBe("value");
    expect(problemOf(nested(MAX_YAML_DEPTH + 1))).toMatchObject({
      params: { yamlCode: "TOO_DEEP" },
      line: 1,
    });
  });

  it("SI-02 leaves the stack trace limit of the process as it was, after a good and a bad text", () => {
    const limit = Error.stackTraceLimit;

    readYamlSource("a: 1\n");
    readYamlSource("a: [\n");

    expect(Error.stackTraceLimit).toBe(limit);
  });

  it("SI-02 does not pass on the message of the library, which can quote the file", () => {
    const problem = JSON.stringify(problemOf("secret: [unclosed\n"));

    expect(problem).not.toContain("secret");
  });
});
