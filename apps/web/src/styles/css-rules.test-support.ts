/** A CSS rule: its selector text and its declarations as property to value. */
export interface CssRule {
  readonly selector: string;
  readonly declarations: ReadonlyMap<string, string>;
}

/**
 * Splits flat CSS (no nesting; at-rules are skipped by their blocks) into rules.
 *
 * @param css - The stylesheet text.
 */
export function parseRules(css: string): readonly CssRule[] {
  const rules: CssRule[] = [];
  const withoutComments = css.replaceAll(/\/\*[\s\S]*?\*\//gu, "");
  for (const match of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/gu)) {
    const declarations = new Map<string, string>();
    for (const declaration of (match[2] ?? "").split(";")) {
      const colon = declaration.indexOf(":");
      if (colon > 0) {
        declarations.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
      }
    }
    rules.push({ selector: (match[1] ?? "").trim().replaceAll(/\s+/gu, " "), declarations });
  }
  return rules;
}

/**
 * The declarations of the rule whose selector list is exactly `selector`.
 *
 * @param css - The stylesheet text.
 * @param selector - The selector text as written, for example `.button[aria-pressed="true"]`.
 */
export function declarationsOf(css: string, selector: string): ReadonlyMap<string, string> {
  const rule = parseRules(css).find((candidate) => candidate.selector === selector);
  if (rule === undefined) {
    throw new Error(`Selector ${selector} is not in the stylesheet`);
  }
  return rule.declarations;
}
