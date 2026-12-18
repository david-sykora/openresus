import { describe, expect, it } from "vitest";

import { checkTestTitles, extractTestTitles } from "./test-titles.js";

import type { DefinedRequirement } from "./spec-parser.js";

/** Builds a test call line without writing the call syntax literally in this file. */
function call(name: string, title: string, quote = '"'): string {
  return `${name}(${quote}${title}${quote}, () => {});`;
}

/** Builds an each call: `name(table)(title, () => {});` */
function eachCall(name: string, table: string, titleLiteral: string): string {
  return `${name}(${table})(${titleLiteral}, () => {});`;
}

function requirements(
  entries: readonly DefinedRequirement[],
): ReadonlyMap<string, DefinedRequirement> {
  return new Map(entries.map((entry) => [entry.id, entry]));
}

const DEFINED = requirements([
  { id: "L15-AED-001", path: "docs/devices/x/a.md", line: 3, kind: "primary", retired: false },
  { id: "L15-AED-002", path: "docs/devices/x/a.md", line: 4, kind: "primary", retired: true },
]);

describe("extractTestTitles", () => {
  it("reads string titles of it, test and describe in any quote style", () => {
    const text = [
      call("describe", "suite"),
      call("it", "single", "'"),
      call("test", "template", "`"),
      call("it.only", "modifier"),
    ].join("\n");
    expect(extractTestTitles(text)).toEqual([
      { title: "suite", line: 1 },
      { title: "single", line: 2 },
      { title: "template", line: 3 },
      { title: "modifier", line: 4 },
    ]);
  });

  it("reads titles of calls with chained modifiers", () => {
    const text = [
      call("it.concurrent.only", "chained"),
      call("test.skip", "skipped"),
      call("describe.sequential.skip", "suite"),
    ].join("\n");
    expect(extractTestTitles(text).map((entry) => entry.title)).toEqual([
      "chained",
      "skipped",
      "suite",
    ]);
  });

  it("reads titles of each tables written as an argument list", () => {
    const table = '[["a", 1], ["b (x)", 2], [`c)`, 3]]';
    const text = [
      eachCall("it.each", table, '"first %s"'),
      eachCall("test.concurrent.each", table, "'second %s'"),
      eachCall("describe.each", "[1, 2]", "`third`"),
    ].join("\n");
    expect(extractTestTitles(text)).toEqual([
      { title: "first %s", line: 1 },
      { title: "second %s", line: 2 },
      { title: "third", line: 3 },
    ]);
  });

  it("reads each calls whose title is on a later line", () => {
    const text = eachCall("it.each", "[1,\n 2]", '\n  "split %s"');
    expect(extractTestTitles(text)).toEqual([{ title: "split %s", line: 1 }]);
  });

  it("reads titles of each tables written as a tagged template", () => {
    const text = "it.each`\n  a | b\n  1 | 2\n`(" + '"tagged $a", () => {});';
    expect(extractTestTitles(text)).toEqual([{ title: "tagged $a", line: 1 }]);
  });

  it("ignores each calls without a literal title or with a broken table", () => {
    const text = [
      "it.each([1, 2])(name, () => {});",
      "it.each([1, 2]);",
      "it.each([1, 2",
      "it.each`never closed",
    ].join("\n");
    expect(extractTestTitles(text)).toEqual([]);
  });

  it("skips escaped quotes and brackets inside an each table", () => {
    const text = eachCall("it.each", '["a\\"), b", 1]', '"escaped"');
    expect(extractTestTitles(text)).toEqual([{ title: "escaped", line: 1 }]);
  });

  it("ignores an each table with an unterminated string", () => {
    expect(extractTestTitles(eachCall("it.each", '["open, 1]', '"x"'))).toEqual([]);
  });

  it("reads a title on the line after the opening parenthesis and reports the call line", () => {
    const text = `\nit(\n  "split title",\n  () => {},\n);`;
    expect(extractTestTitles(text)).toEqual([{ title: "split title", line: 2 }]);
  });

  it("ignores calls of other functions and non-literal titles", () => {
    const text = [
      'submit("not a test");',
      'itemize("nor this");',
      `it(name, () => {});`,
      "digest('x');",
    ].join("\n");
    expect(extractTestTitles(text)).toEqual([]);
  });
});

describe("checkTestTitles", () => {
  it("accepts titles that reference a defined, non-retired requirement", () => {
    const files = [{ path: "a.test.ts", text: call("it", "L15-AED-001 does a thing") }];
    expect(checkTestTitles(files, DEFINED)).toEqual([]);
  });

  it("ignores titles that do not start with a requirement ID", () => {
    const files = [
      { path: "a.test.ts", text: call("it", "does a thing for L15-AED-999") },
      { path: "b.test.ts", text: call("it", "AB-05 tool requirement") },
    ];
    expect(checkTestTitles(files, DEFINED)).toEqual([]);
  });

  it("reports a title that references an unknown requirement", () => {
    const files = [{ path: "a.test.ts", text: `\n${call("it", "L15-AED-999 does a thing")}` }];
    expect(checkTestTitles(files, DEFINED)).toEqual([
      {
        path: "a.test.ts",
        line: 2,
        message:
          "L15-AED-999: test title references a requirement that is not defined in any specification",
      },
    ]);
  });

  it("checks each table titles like any other title", () => {
    const text = eachCall("it.each", "[1, 2]", '"L15-AED-999 for %s"');
    expect(checkTestTitles([{ path: "a.test.ts", text }], DEFINED).map((p) => p.message)).toEqual([
      "L15-AED-999: test title references a requirement that is not defined in any specification",
    ]);
    const passing = eachCall("test.each", "[1, 2]", '"L15-AED-001 for %s"');
    expect(checkTestTitles([{ path: "a.test.ts", text: passing }], DEFINED)).toEqual([]);
  });

  it("reports a title that references a retired requirement", () => {
    const files = [{ path: "a.test.ts", text: call("describe", "L15-AED-002 old behaviour") }];
    expect(checkTestTitles(files, DEFINED)).toEqual([
      {
        path: "a.test.ts",
        line: 1,
        message: "L15-AED-002: test title references a retired requirement (docs/devices/x/a.md:4)",
      },
    ]);
  });
});
