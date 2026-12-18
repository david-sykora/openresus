import { AxeBuilder } from "@axe-core/playwright";

import type { Page } from "@playwright/test";

/**
 * WCAG 2.0, 2.1 and 2.2 A and AA, as axe-core 4.13 tags them.
 * There is no `wcag22a` tag: the 2.2 A rules axe checks are already under
 * `wcag2a`. No rule is disabled.
 */
const WCAG_AA_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

/** Fails when the page has a WCAG 2.2 AA violation; the journeys call it. */
export async function expectNoAxeViolations(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).withTags([...WCAG_AA_TAGS]).analyze();
  if (results.violations.length === 0) {
    return;
  }
  const summary = results.violations
    .map((violation) => {
      const nodes = violation.nodes
        .slice(0, 3)
        .map(
          (node) =>
            `  ${node.target.join(" ")}: ${node.any.at(0)?.message ?? node.failureSummary ?? ""}`,
        );
      return [`${violation.id}: ${violation.help}`, ...nodes].join("\n");
    })
    .join("\n");
  throw new Error(`Accessibility violations:\n${summary}`);
}
