import { describe, expect, it } from "vitest";

import { SpdxSyntaxError } from "./errors.js";
import { isAllowedExpression, parseSpdxExpression } from "./spdx.js";

const ALLOWED: ReadonlySet<string> = new Set(["mit", "isc", "apache-2.0", "gpl-3.0-only"]);

function allowed(text: string): boolean {
  return isAllowedExpression(parseSpdxExpression(text), ALLOWED);
}

describe("parseSpdxExpression", () => {
  it("parses a single identifier", () => {
    expect(parseSpdxExpression("MIT")).toEqual({ kind: "licence", id: "MIT" });
  });

  it("parses identifiers with dots, dashes and a plus sign", () => {
    expect(parseSpdxExpression("LGPL-2.1+")).toEqual({ kind: "licence", id: "LGPL-2.1+" });
  });

  it("gives AND higher precedence than OR", () => {
    expect(parseSpdxExpression("MIT OR ISC AND Apache-2.0")).toEqual({
      kind: "or",
      left: { kind: "licence", id: "MIT" },
      right: {
        kind: "and",
        left: { kind: "licence", id: "ISC" },
        right: { kind: "licence", id: "Apache-2.0" },
      },
    });
  });

  it("lets parentheses override the precedence", () => {
    expect(parseSpdxExpression("(MIT OR ISC) AND Apache-2.0")).toEqual({
      kind: "and",
      left: {
        kind: "or",
        left: { kind: "licence", id: "MIT" },
        right: { kind: "licence", id: "ISC" },
      },
      right: { kind: "licence", id: "Apache-2.0" },
    });
  });

  it("treats WITH as the base licence and drops the exception", () => {
    expect(parseSpdxExpression("GPL-2.0-or-later WITH Classpath-exception-2.0")).toEqual({
      kind: "licence",
      id: "GPL-2.0-or-later",
    });
  });

  it("accepts surrounding whitespace and nested parentheses", () => {
    expect(parseSpdxExpression("  ((MIT))  ")).toEqual({ kind: "licence", id: "MIT" });
  });

  it.each([
    ["an empty string", ""],
    ["only whitespace", "   "],
    ["a dangling operator", "MIT OR"],
    ["a leading operator", "OR MIT"],
    ["two identifiers without operator", "MIT ISC"],
    ["an unbalanced opening parenthesis", "(MIT"],
    ["an unbalanced closing parenthesis", "MIT)"],
    ["a WITH without exception", "MIT WITH"],
    ["a WITH after an operator", "MIT OR WITH ISC"],
    ["lower case operators", "MIT or ISC"],
    ["a forbidden character", "MIT; rm -rf"],
    ["an empty group", "()"],
  ])("rejects %s", (_description, text) => {
    expect(() => parseSpdxExpression(text)).toThrow(SpdxSyntaxError);
  });
});

describe("isAllowedExpression", () => {
  it("allows a listed identifier", () => {
    expect(allowed("MIT")).toBe(true);
  });

  it("compares identifiers case-insensitively", () => {
    expect(allowed("apache-2.0")).toBe(true);
    expect(allowed("Gpl-3.0-ONLY")).toBe(true);
  });

  it("rejects an identifier that is not listed", () => {
    expect(allowed("GPL-2.0-only")).toBe(false);
  });

  it("passes OR when any alternative is allowed", () => {
    expect(allowed("GPL-2.0-only OR MIT")).toBe(true);
    expect(allowed("MIT OR GPL-2.0-only")).toBe(true);
  });

  it("fails OR when no alternative is allowed", () => {
    expect(allowed("GPL-2.0-only OR AGPL-3.0-only")).toBe(false);
  });

  it("requires all operands of AND", () => {
    expect(allowed("MIT AND ISC")).toBe(true);
    expect(allowed("MIT AND GPL-2.0-only")).toBe(false);
    expect(allowed("GPL-2.0-only AND MIT")).toBe(false);
  });

  it("evaluates parentheses", () => {
    expect(allowed("(MIT OR GPL-2.0-only) AND ISC")).toBe(true);
    expect(allowed("(GPL-2.0-only OR AGPL-3.0-only) AND ISC")).toBe(false);
    expect(allowed("MIT AND (GPL-2.0-only OR ISC)")).toBe(true);
  });

  it("evaluates WITH as the base licence", () => {
    expect(allowed("MIT WITH Some-exception")).toBe(true);
    expect(allowed("GPL-2.0-only WITH Classpath-exception-2.0")).toBe(false);
  });
});
