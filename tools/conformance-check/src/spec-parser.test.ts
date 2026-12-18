import { describe, expect, it } from "vitest";

import { indexDefinitions, isSpecFileName, parseSpecFile } from "./spec-parser.js";

import type { DefinedRequirement } from "./spec-parser.js";

describe("isSpecFileName", () => {
  it("accepts Markdown files that are not reserved", () => {
    expect(isSpecFileName("06-aed.md")).toBe(true);
    expect(isSpecFileName("notes.md")).toBe(true);
  });

  it("rejects reserved files and other file types", () => {
    expect(isSpecFileName("conformance.md")).toBe(false);
    expect(isSpecFileName("open-questions.md")).toBe(false);
    expect(isSpecFileName("README.md")).toBe(false);
    expect(isSpecFileName("layout.json")).toBe(false);
  });
});

describe("parseSpecFile", () => {
  it("defines a requirement by a table row with the ID in the first cell", () => {
    const text = ["# Title", "", "| ID | Rule |", "| --- | --- |", "| L15-AED-001 | Do it |"].join(
      "\n",
    );
    expect(parseSpecFile("docs/devices/x/a.md", text)).toEqual([
      { id: "L15-AED-001", path: "docs/devices/x/a.md", line: 5, kind: "primary", retired: false },
    ]);
  });

  it("form (a) ignores a first cell that is not exactly one ID", () => {
    const text = "| L15-AED-001 extra | a |\n| see L15-AED-002 | b |\nL15-AED-003 | c |";
    expect(parseSpecFile("a.md", text)).toEqual([]);
  });

  it("form (b) defines a requirement by the last cell of a table row", () => {
    const text = "| ON | LED | L15-CTL-001 |\n|---|---|---|";
    expect(parseSpecFile("a.md", text)).toEqual([
      { id: "L15-CTL-001", path: "a.md", line: 1, kind: "trailing", retired: false },
    ]);
  });

  it("form (b) ignores a last cell that is not exactly one ID", () => {
    const text = [
      "| ON | LED | L15-CTL-001 and more |",
      "| ON | LED | see L15-CTL-002 |",
      "| ON | LED | L15-CTL-003/004 |",
      "| ON | LED | |",
      "| ON | L15-CTL-005 | text |",
      "| ON | LED | L15-CTL-006",
      "|",
    ].join("\n");
    expect(parseSpecFile("a.md", text)).toEqual([]);
  });

  it("form (b) does not repeat an ID that is also the first cell", () => {
    expect(parseSpecFile("a.md", "| L15-AED-001 | text | L15-AED-001 |")).toEqual([
      { id: "L15-AED-001", path: "a.md", line: 1, kind: "primary", retired: false },
    ]);
  });

  it("form (b) and (a) both apply when a row has different IDs at both ends", () => {
    const kinds = parseSpecFile("a.md", "| L15-AED-001 | text | L15-AED-002 |").map(
      (definition) => `${definition.id}:${definition.kind}`,
    );
    expect(kinds).toEqual(["L15-AED-001:primary", "L15-AED-002:trailing"]);
  });

  it("form (c) defines a requirement by a marker at the end of a line", () => {
    const text =
      "Plain sentence. (L15-ALM-020)\n(L15-ALM-022)\nText. (L15-ALM-025; not specified: OQ-032)";
    expect(
      parseSpecFile("a.md", text).map((definition) => [definition.id, definition.kind]),
    ).toEqual([
      ["L15-ALM-020", "marker"],
      ["L15-ALM-022", "marker"],
      ["L15-ALM-025", "marker"],
    ]);
  });

  it("form (c) accepts trailing white space and CRLF after the marker", () => {
    expect(parseSpecFile("a.md", "Text. (L15-ALM-020)  \r\n").map((d) => d.id)).toEqual([
      "L15-ALM-020",
    ]);
  });

  it("form (c) does not treat references as definitions", () => {
    const text = [
      "Sweep speeds derived from px/mm (L15-SCR-002/004), never from the width.",
      "Alert tone (L15-ALM-034) and duplicated as text.",
      "The ramp ends at charge completion (L15-SND-001).",
      "Rules apply (L15-PWR-004/005)",
      "Mentions L15-AED-012 in the middle of a sentence",
      "Ends with an ID but no parentheses L15-AED-013",
      "Range (L15-PWR-020..024)",
      "Bad marker (L15-AED-1)",
    ].join("\n");
    expect(parseSpecFile("a.md", text)).toEqual([]);
  });

  it("form (c) does not apply to table rows", () => {
    expect(parseSpecFile("a.md", "| Text (L15-ALM-020) | other |")).toEqual([]);
  });

  it("marks rows containing RETIRED as retired requirements", () => {
    const text = "| L15-AED-003 | RETIRED: replaced by L15-AED-004 |";
    expect(parseSpecFile("a.md", text)).toEqual([
      { id: "L15-AED-003", path: "a.md", line: 1, kind: "primary", retired: true },
    ]);
  });

  it("does not mark non-primary definitions as retired", () => {
    const text = "| RETIRED | row | L15-AED-001 |\nRETIRED text (L15-AED-002)";
    expect(parseSpecFile("a.md", text).map((definition) => definition.retired)).toEqual([
      false,
      false,
    ]);
  });

  it("keeps duplicate definitions so they can be reported", () => {
    const text = "| L15-AED-001 | a |\n| L15-AED-001 | b |";
    expect(parseSpecFile("a.md", text).map((definition) => definition.line)).toEqual([1, 2]);
  });

  it("reads CRLF files", () => {
    const text = "| L15-AED-001 | a |\r\n| L15-AED-002 | b |\r\n";
    expect(parseSpecFile("a.md", text).map((definition) => definition.id)).toEqual([
      "L15-AED-001",
      "L15-AED-002",
    ]);
  });
});

describe("indexDefinitions", () => {
  function entry(id: string, kind: DefinedRequirement["kind"], line: number): DefinedRequirement {
    return { id, path: "a.md", line, kind, retired: false };
  }

  it("uses the union of all forms", () => {
    const index = indexDefinitions([
      entry("L15-AED-001", "primary", 1),
      entry("L15-AED-002", "trailing", 2),
      entry("L15-AED-003", "marker", 3),
    ]);
    expect([...index.keys()]).toEqual(["L15-AED-001", "L15-AED-002", "L15-AED-003"]);
  });

  it("prefers primary over trailing over marker and the first within a kind", () => {
    const index = indexDefinitions([
      entry("L15-AED-001", "marker", 1),
      entry("L15-AED-001", "trailing", 2),
      entry("L15-AED-001", "trailing", 3),
      entry("L15-AED-001", "primary", 4),
      entry("L15-AED-001", "primary", 5),
    ]);
    expect(index.get("L15-AED-001")?.line).toBe(4);
    expect(
      indexDefinitions([
        entry("L15-AED-002", "marker", 1),
        entry("L15-AED-002", "trailing", 2),
      ]).get("L15-AED-002")?.line,
    ).toBe(2);
  });
});
