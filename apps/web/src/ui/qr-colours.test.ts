import { describe, expect, it } from "vitest";

import tokensCss from "../styles/tokens.css?raw";
import { contrastRatio } from "./contrast.test-support.js";

/** The value of a custom property inside the rule that starts with `selector`. */
function tokenIn(selector: string, name: string): string {
  const start = tokensCss.indexOf(`${selector} {`);
  const end = tokensCss.indexOf("\n}", start);
  const line = tokensCss
    .slice(start, end)
    .split("\n")
    .find((candidate) => candidate.trim().startsWith(`${name}:`));
  const value = line?.split(":")[1]?.trim().replace(";", "");
  if (start < 0 || value === undefined) {
    throw new Error(`${name} is missing from ${selector}`);
  }
  return value;
}

const DARK = ":root";
const LIGHT = ':root[data-theme="light"]';

describe("QR symbol colours", () => {
  it("keeps its own dark values in the dark theme", () => {
    expect(tokenIn(DARK, "--color-qr-ink")).toBe("#111417");
    expect(tokenIn(DARK, "--color-qr-paper")).toBe("#f1f3f5");
  });

  it("draws dark modules on a light square in the light theme", () => {
    expect(tokenIn(LIGHT, "--color-qr-ink")).toBe("#14181c");
    expect(tokenIn(LIGHT, "--color-qr-paper")).toBe("#ffffff");
  });

  it("keeps the modules far darker than the square in both themes", () => {
    for (const selector of [DARK, LIGHT]) {
      const ratio = contrastRatio(
        tokenIn(selector, "--color-qr-ink"),
        tokenIn(selector, "--color-qr-paper"),
      );
      expect(ratio).toBeGreaterThanOrEqual(7);
    }
  });
});
