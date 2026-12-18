/** One rule a screen stylesheet breaks. */
export interface ScreenCssViolation {
  /** Short rule name. */
  readonly rule: "uppercase" | "ui-class" | "border-width" | "radius";
  /** The offending line, trimmed. */
  readonly line: string;
}

/** Ways a screen module can reach a class of a `ui/` component. */
const UI_CLASS_REACH: readonly RegExp[] = [
  /:global\b/u,
  /\[class[~*^$|]?=/u,
  /\bcomposes:[^;]*\bfrom\s+["'][^"']*\/ui\//u,
  /@value\b[^;]*\bfrom\s+["'][^"']*\/ui\//u,
  /@import\b[^;]*\/ui\//u,
];

/**
 * Finds what a screen stylesheet (a module outside `ui/`) must not do. A screen never changes the
 * case of a word (the text catalogue does), never reaches a class of a `ui/` component
 * (a variant is a prop of the component, ADR 0021), draws borders with `--border-width` and small
 * radii with `--radius-sm`.
 *
 * @param css - The text of the screen stylesheet.
 * @returns The violations, in file order; empty when the stylesheet is clean.
 */
export function findScreenCssViolations(css: string): readonly ScreenCssViolation[] {
  const withoutComments = css.replaceAll(/\/\*[\s\S]*?\*\//gu, "");
  const violations: ScreenCssViolation[] = [];
  for (const raw of withoutComments.split("\n")) {
    const line = raw.trim();
    if (/(?:^|[\s{;])text-transform:\s*uppercase\b/u.test(line)) {
      violations.push({ rule: "uppercase", line });
    }
    if (UI_CLASS_REACH.some((pattern) => pattern.test(line))) {
      violations.push({ rule: "ui-class", line });
    }
    if (/(?:^|[\s{;])border[\w-]*:[^;]*var\(--focus-width\)/u.test(line)) {
      violations.push({ rule: "border-width", line });
    }
    if (
      /(?:^|[\s{;])outline[\w-]*:[^;]*var\(--focus-width\)[^;]*var\(--color-(?:border|line)\)/u.test(
        line,
      )
    ) {
      violations.push({ rule: "border-width", line });
    }
    if (line.includes("var(--radius)")) {
      violations.push({ rule: "radius", line });
    }
  }
  return violations;
}
