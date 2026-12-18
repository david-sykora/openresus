import { describe, expect, it } from "vitest";

import { findScreenCssViolations } from "./screen-css-rules.test-support.js";

/** Every CSS module of `apps/web/src` outside `ui/`, path to text. */
const SCREEN_MODULES = import.meta.glob<string>(["../**/*.module.css", "!../ui/**"], {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The paths of the screen modules, sorted. */
function screenModules(): readonly string[] {
  return Object.keys(SCREEN_MODULES).sort();
}

/** The text of one screen module. */
function textOf(path: string): string {
  return new Map(Object.entries(SCREEN_MODULES)).get(path) ?? "";
}

describe("screen stylesheets", () => {
  it("finds the screen modules it checks", () => {
    const modules = screenModules();
    expect(modules.length).toBeGreaterThan(20);
    expect(modules.some((path) => path.startsWith("../control-panel/"))).toBe(true);
    expect(modules.some((path) => path.startsWith("../landing/"))).toBe(true);
    expect(modules.some((path) => path.startsWith("../routes/"))).toBe(true);
    expect(modules.some((path) => path.startsWith("../ui/"))).toBe(false);
  });

  it("no screen module changes the case of a word or selects a ui class", () => {
    for (const path of screenModules()) {
      const violations = findScreenCssViolations(textOf(path));
      expect(
        violations.filter((v) => v.rule === "uppercase" || v.rule === "ui-class"),
        path,
      ).toEqual([]);
    }
  });

  it("no screen module draws a border with the focus width or a small radius with --radius", () => {
    for (const path of screenModules()) {
      const violations = findScreenCssViolations(textOf(path));
      expect(
        violations.filter((v) => v.rule === "border-width" || v.rule === "radius"),
        path,
      ).toEqual([]);
    }
  });

  it("DS-02 no CSS module uses the old inverted selection fill", () => {
    const old = /#f1f3f5/iu;
    for (const path of screenModules()) {
      expect(old.test(textOf(path)), path).toBe(false);
    }
  });

  it("reports uppercase text, a reach into ui classes and old border and radius values", () => {
    const css = [
      ".a { text-transform: uppercase; }",
      ".b :global(.Button_primary) { color: red; }",
      '.c [class*="Button"] { color: red; }',
      '.d { composes: primary from "../../ui/Button.module.css"; }',
      '@value primary from "../ui/Button.module.css";',
      "\n.e {\n  outline: var(--focus-width) solid var(--color-border);\n  border: var(--focus-width) solid var(--color-border);\n  border-radius: var(--radius);\n}",
    ].join("\n");
    const rules = findScreenCssViolations(css).map((violation) => violation.rule);
    expect(rules).toContain("uppercase");
    expect(rules.filter((rule) => rule === "ui-class")).toHaveLength(4);
    expect(rules).toContain("border-width");
    expect(rules).toContain("radius");
  });

  it("accepts a clean module, comments, outlines and the small radius", () => {
    const css = [
      "/* text-transform: uppercase; is not a declaration here */",
      ".a {",
      "  text-transform: none;",
      "  outline: var(--focus-width) solid var(--color-focus);",
      "  border: var(--border-width) solid var(--color-border);",
      "  border-radius: var(--radius-sm);",
      "}",
    ].join("\n");
    expect(findScreenCssViolations(css)).toEqual([]);
  });
});
