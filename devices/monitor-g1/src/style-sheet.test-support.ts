import CONTROLS_CSS from "./screen/Controls.module.css?raw";
import FONT_CSS from "./screen/fonts.module.css?raw";
import SCREEN_CSS from "./screen/Screen.module.css?raw";

/** The declarations of one rule, by property. */
export type Declarations = ReadonlyMap<string, string>;

/** One rule of a style sheet: its selectors and its declarations. */
export interface Rule {
  readonly selector: string;
  readonly declarations: Declarations;
}

/** The raw text of the two style sheets of the screen and of the font sheet. */
export const SHEETS: Readonly<Record<"screen" | "controls" | "fonts", string>> = {
  screen: SCREEN_CSS,
  controls: CONTROLS_CSS,
  fonts: FONT_CSS,
};

/**
 * Reads the rules of a style sheet that has no nested rules and no at-rule but `@font-face`: a
 * selector list is split into one rule per selector, comments are dropped.
 *
 * @param css - The text of the sheet.
 * @returns The rules in the order of the sheet.
 */
export function rulesOf(css: string): readonly Rule[] {
  const text = css.replaceAll(/\/\*[\s\S]*?\*\//gu, "");
  const rules: Rule[] = [];
  for (const match of text.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
    const [, selectors = "", body = ""] = match;
    const declarations = new Map<string, string>();
    for (const declaration of body.split(";")) {
      const colon = declaration.indexOf(":");
      if (colon > 0) {
        declarations.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
      }
    }
    for (const selector of selectors.split(",")) {
      rules.push({ selector: selector.trim().replaceAll(/\s+/gu, " "), declarations });
    }
  }
  return rules;
}

/**
 * The value of a property of a selector over a list of sheets: the last rule with exactly this
 * selector that sets the property wins.
 *
 * @param rules - The rules of the sheets in the order of the sheets.
 * @param selector - The selector, for example `.number`.
 * @param property - The property, for example `font-size`.
 * @returns The value, or `undefined` when no rule sets it.
 */
export function valueOf(
  rules: readonly Rule[],
  selector: string,
  property: string,
): string | undefined {
  let found: string | undefined;
  for (const rule of rules) {
    if (rule.selector === selector) {
      found = rule.declarations.get(property) ?? found;
    }
  }
  return found;
}

/** All rules of the screen and the controls sheet. */
export const ALL_RULES: readonly Rule[] = [...rulesOf(SCREEN_CSS), ...rulesOf(CONTROLS_CSS)];
