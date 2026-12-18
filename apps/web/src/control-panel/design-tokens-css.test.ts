import { describe, expect, it } from "vitest";

import { parseRules } from "../styles/css-rules.test-support.js";

/** The CSS modules of the control panel that use design tokens only. */
const MODULES: ReadonlyMap<string, string> = new Map(
  Object.entries({
    ...import.meta.glob<string>("./device/*.module.css", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
    ...import.meta.glob<string>("./checklist/*.module.css", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
    ...import.meta.glob<string>("./dock/*.module.css", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
    ...import.meta.glob<string>("./shell/units-dialog.module.css", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  }),
);

/** A radius is one of the radius tokens. */
const RADIUS_TOKEN = /^var\(--radius-(?:sm|md|card|pill)\)$/u;

/** A border is a hairline, or two hairlines, in a token colour, or none. */
const BORDER_VALUE =
  /^(?:var\(--border-width\)|calc\(var\(--border-width\) \* 2\)) (?:solid|dashed) (?:var\(--[a-z-]+\)|transparent)$|^(?:none|0)$/u;

/** A colour is a custom property (a token or a local name for one) or a keyword. */
const COLOUR_VALUE = /^(?:var\(--[a-z-]+\)|transparent|inherit|currentcolor)$/u;

/** The properties that hold a fill or a text colour. */
const COLOUR_PROPERTIES: ReadonlySet<string> = new Set(["background", "background-color", "color"]);

function holdsColour(property: string): boolean {
  return (
    COLOUR_PROPERTIES.has(property) || (property.startsWith("border") && property.endsWith("color"))
  );
}

/** One declaration with its file and selector, for a readable failure message. */
interface Declaration {
  readonly file: string;
  readonly selector: string;
  readonly property: string;
  readonly value: string;
}

function declarations(): readonly Declaration[] {
  const found: Declaration[] = [];
  for (const [file, css] of MODULES) {
    for (const rule of parseRules(css)) {
      for (const [property, value] of rule.declarations) {
        found.push({ file, selector: rule.selector, property, value });
      }
    }
  }
  return found;
}

function offending(test: (declaration: Declaration) => boolean): readonly string[] {
  return declarations()
    .filter(test)
    .map((entry) => `${entry.file} ${entry.selector} { ${entry.property}: ${entry.value} }`);
}

describe("control panel styles of the panel Monitor, Evaluation, the dock and the units dialog", () => {
  it("PV-03 finds the style files of the touched modules", () => {
    const files = [...MODULES.keys()];
    for (const name of [
      "device.module.css",
      "checklist.module.css",
      "dock.module.css",
      "units-dialog.module.css",
    ]) {
      expect(files.some((file) => file.endsWith(name))).toBe(true);
    }
  });

  it("PV-03 has no colour literal outside the tokens", () => {
    expect(
      offending((entry) =>
        /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\(/iu.test(entry.value),
      ),
    ).toEqual([]);
  });

  it("PV-03 draws every radius with a radius token", () => {
    expect(
      offending(
        (entry) =>
          entry.property.startsWith("border") &&
          entry.property.endsWith("radius") &&
          !RADIUS_TOKEN.test(entry.value),
      ),
    ).toEqual([]);
  });

  it("PV-03 draws every border width with the border token", () => {
    expect(
      offending(
        (entry) =>
          entry.property.startsWith("border") &&
          ["radius", "color", "style"].every((part) => !entry.property.endsWith(part)) &&
          !BORDER_VALUE.test(entry.value),
      ),
    ).toEqual([]);
  });

  it("PV-03 colours borders and fills only with a custom property or a keyword", () => {
    expect(
      offending((entry) => holdsColour(entry.property) && !COLOUR_VALUE.test(entry.value)),
    ).toEqual([]);
  });
});
