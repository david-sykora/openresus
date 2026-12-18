import { describe, expect, it } from "vitest";

import tokensCss from "../styles/tokens.css?raw";
import { contrastRatio, requiredContrastPairs } from "./contrast.test-support.js";

/** Hex colours the design reference fixes. The device-host tokens are not in this list. */
const EXPECTED_COLOURS: Readonly<Record<string, string>> = {
  "--color-bg": "#111417",
  "--color-surface": "#1b2025",
  "--color-raised": "#262c33",
  "--color-border": "#76808b",
  "--color-line": "#3a424b",
  "--color-text": "#f1f3f5",
  "--color-muted": "#aab2bb",
  "--color-selected-bg": "#263252",
  "--color-selected-text": "#c9d7ff",
  "--color-danger": "#ff8a80",
  "--color-warn": "#ffcc66",
  "--color-ok": "#7ad9a0",
  "--color-focus": "#ffd166",
  "--color-vital-hr": "#74c62c",
  "--color-vital-spo2": "#95c0e8",
  "--color-vital-co2": "#f69b39",
  "--color-vital-hr-tint": "#2b3e26",
  "--color-vital-spo2-tint": "#313d48",
  "--color-vital-co2-tint": "#423629",
};

function tokenValue(css: string, name: string): string {
  const prefix = `${name}:`;
  for (const line of css.split("\n")) {
    const trimmed = line.trim();
    if (trimmed.startsWith(prefix)) {
      return trimmed.slice(prefix.length).trim().replace(/;$/, "");
    }
  }
  throw new Error(`${name} is missing from tokens.css`);
}

describe("design tokens", () => {
  const css = tokensCss;

  it("defines the design-reference colours", () => {
    for (const [name, hex] of Object.entries(EXPECTED_COLOURS)) {
      expect(tokenValue(css, name)).toBe(hex);
    }
  });

  it("keeps the device-host colours and spacing", () => {
    expect(tokenValue(css, "--color-page-background")).toBe("#0e1013");
    expect(tokenValue(css, "--space-2")).toBe("8px");
    expect(tokenValue(css, "--space-3")).toBe("12px");
  });

  it("meets the contrast floors on every required pair", () => {
    for (const pair of requiredContrastPairs()) {
      expect(contrastRatio(pair.foreground, pair.background)).toBeGreaterThanOrEqual(pair.minimum);
    }
  });

  it("VT-01 requires the vital colour pairs on surface and on their tint", () => {
    const names = requiredContrastPairs().map((pair) => pair.name);
    for (const name of ["hr", "spo2", "co2"]) {
      expect(names).toContain(`vital ${name} on surface`);
      expect(names).toContain(`vital ${name} on its tint`);
    }
  });

  it("sets the motion token to 0 ms when motion is reduced", () => {
    expect(css).toContain("--motion-duration: 150ms;");
    const reduced = css.slice(css.indexOf("prefers-reduced-motion"));
    expect(reduced).toContain("--motion-duration: 0ms;");
  });
});
