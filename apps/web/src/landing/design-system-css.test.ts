import { describe, expect, it } from "vitest";

import { parseRules } from "../styles/css-rules.test-support.js";

/** Every CSS module of the landing page and of the setup and connection steps, with its text. */
const MODULES: ReadonlyMap<string, string> = new Map(
  Object.entries({
    ...import.meta.glob<string>("./*.module.css", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
    ...import.meta.glob<string>("../control-panel/preparation/*.module.css", {
      query: "?raw",
      import: "default",
      eager: true,
    }),
  }),
);

/** A radius is one of the radius tokens. */
const RADIUS_TOKEN = /^var\(--radius-(?:sm|md|card|pill)\)$/u;

/** A border is a hairline in a token colour, or none. */
const BORDER_VALUE =
  /^var\(--border-width\) (?:solid|dashed) (?:var\(--[a-z-]+\)|transparent)$|^none$/u;

/**
 * The 2 px outline in the text colour that the paper look draws around the number of a step and around
 * a choice (LL-21, LK-04). There is no token for it; it is allowed in this one form only.
 */
const STRONG_OUTLINE_VALUE = /^0\.125rem solid var\(--color-ink\)$/u;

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

/** Values that are no token: a radius or a border width written as a number. */
function offending(test: (declaration: Declaration) => boolean): readonly string[] {
  return declarations()
    .filter(test)
    .map((entry) => `${entry.file} ${entry.selector} { ${entry.property}: ${entry.value} }`);
}

/** The style files of the first screen of the landing page. */
const FIRST_SCREEN_MODULES: readonly string[] = [
  "LandingPage",
  "LandingActions",
  "LandingBottomRow",
  "LandingHowItWorks",
  "JoinSessionSection",
  "CreateSessionSection",
];

/** The style files of the opened "How it works" section. */
const SECTION_MODULES: readonly string[] = [
  "LandingHowItWorks",
  "HowItWorks",
  "HowStep",
  "FeatureList",
  "FramedPicture",
  "DevicePicture",
  "EnlargeablePicture",
];

/** The text of a style file of the landing page. */
function moduleText(name: string): string {
  return [...MODULES.entries()].find(([file]) => file.endsWith(`/${name}.module.css`))?.[1] ?? "";
}

describe("landing and setup styles", () => {
  it("LL-15 finds the style files of the first screen and of the setup", () => {
    expect([...MODULES.keys()].some((file) => file.endsWith("setup.module.css"))).toBe(true);
    for (const name of FIRST_SCREEN_MODULES) {
      expect([...MODULES.keys()].some((file) => file.endsWith(`${name}.module.css`))).toBe(true);
    }
  });

  it("LL-15 draws the hairlines of the first screen 1 px wide in the hairline token", () => {
    const lines = declarations().filter(
      (entry) =>
        FIRST_SCREEN_MODULES.some((name) => entry.file.endsWith(`${name}.module.css`)) &&
        entry.property.startsWith("border-block-start"),
    );
    expect(lines.length).toBeGreaterThanOrEqual(3);
    expect(lines.map((entry) => entry.value)).toEqual(
      lines.map(() => "var(--border-width) solid var(--color-hairline)"),
    );
  });

  it("LL-15 takes the text colour and the surface of the first screen from the paper tokens", () => {
    const page = declarations().filter((entry) => entry.file.endsWith("/LandingPage.module.css"));
    const value = (property: string): string | undefined =>
      page.find((entry) => entry.selector === ".page" && entry.property === property)?.value;
    expect(value("color")).toBe("var(--color-ink)");
    expect(value("background-color")).toBe("var(--color-paper)");
  });

  it("LL-03 LL-04 uses no media query but the split breakpoint on the first screen", () => {
    for (const name of FIRST_SCREEN_MODULES) {
      const css = [...MODULES.entries()].find(([file]) => file.endsWith(`${name}.module.css`))?.[1];
      const queries = [...(css ?? "").matchAll(/@media\s*([^{]+)\{/gu)].map((match) =>
        (match[1] ?? "").trim(),
      );
      expect(queries.every((query) => query === "(--split)")).toBe(true);
    }
  });

  it("LL-33 uses no media query but the split breakpoint in the styles of the opened section", () => {
    for (const name of SECTION_MODULES) {
      expect(moduleText(name).length, name).toBeGreaterThan(0);
      const queries = [...moduleText(name).matchAll(/@media\s*([^{]+)\{/gu)].map((match) =>
        (match[1] ?? "").trim(),
      );
      expect(
        queries.every((query) => query === "(--split)"),
        name,
      ).toBe(true);
    }
  });

  it("LL-20 LL-33 draws the hairline above the opened section and above its closing block in the hairline token", () => {
    const lines = declarations().filter(
      (entry) =>
        entry.property === "border-block-start" &&
        ((entry.file.endsWith("/LandingPage.module.css") && entry.selector === ".opened") ||
          (entry.file.endsWith("/LandingHowItWorks.module.css") && entry.selector === ".closing")),
    );
    expect(lines.map((entry) => `${entry.selector} ${entry.value}`).sort()).toEqual([
      ".closing var(--border-width) solid var(--color-hairline)",
      ".opened var(--border-width) solid var(--color-hairline)",
    ]);
  });

  it("LL-21 LL-33 draws the step number as a 32 px circle (36 px from the split) outlined in the text colour, bold", () => {
    const rules = parseRules(moduleText("HowStep")).filter((rule) => rule.selector === ".number");
    expect(rules).toHaveLength(2);
    const [phone, wide] = rules.map((rule) => rule.declarations);
    expect(phone?.get("width")).toBe("2rem");
    expect(phone?.get("height")).toBe("2rem");
    expect(phone?.get("border")).toBe("0.125rem solid var(--color-ink)");
    expect(phone?.get("border-radius")).toBe("var(--radius-pill)");
    expect(phone?.get("font-weight")).toBe("700");
    expect(wide?.get("width")).toBe("2.25rem");
    expect(wide?.get("height")).toBe("2.25rem");
  });

  it("LL-21 LL-23 draws the bullets as plain discs, step 3's short items in two columns with the last across both", () => {
    const rules = parseRules(moduleText("FeatureList"));
    expect(
      rules.find((rule) => rule.selector === ".features")?.declarations.get("list-style-type"),
    ).toBe("disc");
    const short = rules.find((rule) => rule.selector === ".short")?.declarations;
    expect(short?.get("grid-template-columns")).toBe("repeat(2, minmax(0, 1fr))");
    expect(
      rules
        .find((rule) => rule.selector === ".short .feature:last-child")
        ?.declarations.get("grid-column"),
    ).toBe("1 / -1");
  });

  it("LL-22 LL-33 is two equal columns with a 64 px gap from the split, the picture column on the right spanning every row", () => {
    const rules = parseRules(moduleText("HowStep"));
    const step = rules.filter((rule) => rule.selector === ".step")[1]?.declarations;
    expect(step?.get("grid-template-columns")).toBe("repeat(2, minmax(0, 1fr))");
    expect(step?.get("gap")).toBe("var(--app-space-4) 4rem");
    expect(step?.get("align-items")).toBe("start");
    const media = rules.filter((rule) => rule.selector === ".media")[1]?.declarations;
    expect(media?.get("grid-column")).toBe("2");
    expect(media?.get("grid-row")).toBe("1 / -1");
  });

  it("LL-15 has no colour literal outside the tokens", () => {
    expect(
      offending((entry) =>
        /#[0-9a-f]{3,8}\b|\b(?:rgb|rgba|hsl|hsla|oklch|oklab)\(/iu.test(entry.value),
      ),
    ).toEqual([]);
  });

  it("LL-15 draws every radius with a radius token", () => {
    expect(
      offending(
        (entry) =>
          entry.property.startsWith("border") &&
          entry.property.endsWith("radius") &&
          !RADIUS_TOKEN.test(entry.value),
      ),
    ).toEqual([]);
  });

  it("LL-15 draws every border width with the border token", () => {
    expect(
      offending(
        (entry) =>
          entry.property.startsWith("border") &&
          ["radius", "color", "style"].every((part) => !entry.property.endsWith(part)) &&
          !BORDER_VALUE.test(entry.value) &&
          !STRONG_OUTLINE_VALUE.test(entry.value),
      ),
    ).toEqual([]);
  });

  it("LL-15 colours borders and fills only with a custom property or a keyword", () => {
    expect(
      offending((entry) => holdsColour(entry.property) && !COLOUR_VALUE.test(entry.value)),
    ).toEqual([]);
  });
});
