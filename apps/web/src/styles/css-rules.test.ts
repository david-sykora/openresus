import { describe, expect, it } from "vitest";

import { declarationsOf, parseRules } from "./css-rules.test-support.js";

describe("css rule parser", () => {
  it("reads selectors and declarations and ignores comments", () => {
    const rules = parseRules("/* c */\n.a,\n.b { color: red; margin: 0 }\n.c { top: 1px; }");
    expect(rules.map((rule) => rule.selector)).toEqual([".a, .b", ".c"]);
    expect(rules[0]?.declarations.get("margin")).toBe("0");
  });

  it("reads the rules inside a media block", () => {
    const rules = parseRules("@media (--split) {\n  .a { color: red; }\n}");
    expect(rules.map((rule) => rule.selector)).toContain(".a");
  });

  it("finds a rule by selector and fails for a missing one", () => {
    expect(declarationsOf(".a { color: red; }", ".a").get("color")).toBe("red");
    expect(() => declarationsOf(".a { color: red; }", ".b")).toThrow("Selector .b");
  });
});
