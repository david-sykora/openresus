import { describe, expect, it } from "vitest";

import { createTermMatcher, termToPattern } from "./matcher.js";

describe("termToPattern", () => {
  it("matches case-insensitively", () => {
    expect(termToPattern("acme").test("The ACME device")).toBe(true);
  });

  it("matches separator variants of multi-word terms", () => {
    const pattern = termToPattern("widget co");
    expect(pattern.test("widget co")).toBe(true);
    expect(pattern.test("widget_co")).toBe(true);
    expect(pattern.test("widget-co")).toBe(true);
    expect(pattern.test("WidgetCo")).toBe(true);
    expect(pattern.test("widget.co")).toBe(true);
  });

  it("escapes regular expression characters in terms", () => {
    const pattern = termToPattern("a+b(c)");
    expect(pattern.test("xa+b(c)y")).toBe(true);
    expect(pattern.test("aab")).toBe(false);
  });

  it("matches inside identifiers", () => {
    expect(termToPattern("acme").test("createAcmeMonitor")).toBe(true);
  });

  it("does not match a word-end term followed by a letter or digit", () => {
    const pattern = termToPattern("gizm$");
    expect(pattern.test("the GIZM mode")).toBe(true);
    expect(pattern.test("gizm_mode")).toBe(true);
    expect(pattern.test("gizm")).toBe(true);
    expect(pattern.test("gizmo")).toBe(false);
    expect(pattern.test("gizm2")).toBe(false);
  });

  it("treats the word-end marker as a marker, not a literal", () => {
    expect(termToPattern("gizm$").test("gizm$")).toBe(true);
    expect(termToPattern("gizm$").test("xgizm")).toBe(true);
  });
});

describe("createTermMatcher", () => {
  it("reports every matching term with its line number", () => {
    const matcher = createTermMatcher(["acme", "gizmo"]);
    expect(matcher.findMatches("ok\nacme here\nnothing\ngizmo and acme")).toEqual([
      { term: "acme", line: 2 },
      { term: "acme", line: 4 },
      { term: "gizmo", line: 4 },
    ]);
  });

  it("returns no matches for clean text", () => {
    expect(createTermMatcher(["acme"]).findMatches("clean text")).toEqual([]);
  });
});
