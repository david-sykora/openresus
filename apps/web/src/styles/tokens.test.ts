import { describe, expect, it } from "vitest";

import { contrastRatio } from "../ui/contrast.test-support.js";
import tokensCss from "./tokens.css?raw";

/** The custom property declarations of the first rule that starts with `selector`. */
function block(selector: string): ReadonlyMap<string, string> {
  const start = tokensCss.indexOf(`${selector} {`);
  if (start < 0) {
    throw new Error(`${selector} is missing from tokens.css`);
  }
  const end = tokensCss.indexOf("\n}", start);
  const values = new Map<string, string>();
  for (const line of tokensCss.slice(start, end).split("\n")) {
    const match = /^\s*(--[\w-]+):\s*(.+?);\s*$/u.exec(line);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      values.set(match[1], match[2]);
    }
  }
  return values;
}

const DARK = block(":root");
const LIGHT = block(':root[data-theme="light"]');

function value(set: ReadonlyMap<string, string>, name: string): string {
  const found = set.get(name);
  if (found === undefined) {
    throw new Error(`${name} is missing`);
  }
  return found;
}

describe("design system tokens", () => {
  it("DS-01 defines shape, control heights and type scale on :root", () => {
    const expected: Readonly<Record<string, string>> = {
      "--radius-sm": "0.5rem",
      "--radius-md": "0.75rem",
      "--radius-card": "1rem",
      "--radius-pill": "62.5rem",
      "--border-width": "1px",
      "--control-sm": "2.25rem",
      "--control-md": "2.75rem",
      "--control-lg": "3.5rem",
      "--font-size-caption": "0.75rem",
      "--font-size-label": "0.875rem",
      "--font-size-heading": "1.125rem",
      "--font-size-display": "2rem",
      "--font-weight-display": "800",
      "--tracking-tight": "-0.02em",
      "--tracking-caps": "0.08em",
    };
    for (const [name, text] of Object.entries(expected)) {
      expect(value(DARK, name)).toBe(text);
    }
  });

  it("DS-01 defines the four state tints in both colour sets", () => {
    for (const name of [
      "--color-accent-tint",
      "--color-ok-tint",
      "--color-warn-tint",
      "--color-danger-tint",
    ]) {
      expect(value(DARK, name)).toMatch(/^#[\da-f]{6}$/u);
      expect(value(LIGHT, name)).toMatch(/^#[\da-f]{6}$/u);
      expect(value(LIGHT, name)).not.toBe(value(DARK, name));
    }
  });

  it("DS-01 keeps the control heights at 36, 44 and 56 px of a 16 px root", () => {
    const px = (name: string): number => Number.parseFloat(value(DARK, name)) * 16;
    expect([px("--control-sm"), px("--control-md"), px("--control-lg")]).toEqual([36, 44, 56]);
  });

  it("DS-02 draws the selection as the accent tint with readable accent text in both sets", () => {
    expect(value(DARK, "--color-selected-bg")).toBe("#263252");
    expect(value(DARK, "--color-selected-text")).toBe("#c9d7ff");
    expect(value(LIGHT, "--color-selected-bg")).toBe("#e3ebfb");
    expect(value(LIGHT, "--color-selected-text")).toBe("#1d4aa8");
  });

  it("DS-02 uses no white or near-black fill for the selection", () => {
    for (const set of [DARK, LIGHT]) {
      expect(value(set, "--color-selected-bg")).not.toMatch(/^#(?:f1f3f5|ffffff|14181c|111417)$/u);
    }
  });

  it("DS-03 gives the light set the vital colours and their tints", () => {
    expect(value(LIGHT, "--color-vital-hr")).toBe("#3d7a10");
    expect(value(LIGHT, "--color-vital-spo2")).toBe("#2a6aa8");
    expect(value(LIGHT, "--color-vital-co2")).toBe("#b0560a");
    for (const name of ["hr", "spo2", "co2"]) {
      expect(value(LIGHT, `--color-vital-${name}-tint`)).toMatch(/^#[\da-f]{6}$/u);
    }
  });

  it("DS-02 reaches 4.5:1 for the selected text on the selected background in both sets", () => {
    for (const set of [DARK, LIGHT]) {
      expect(
        contrastRatio(value(set, "--color-selected-text"), value(set, "--color-selected-bg")),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("DS-03 reaches 4.5:1 for the light vital colours on the surface and 3:1 on their tint", () => {
    const surface = value(LIGHT, "--color-surface");
    for (const name of ["hr", "spo2", "co2"]) {
      const colour = value(LIGHT, `--color-vital-${name}`);
      expect(contrastRatio(colour, surface), name).toBeGreaterThanOrEqual(4.5);
      // Only the decorative icon sits on the tint: non-text contrast, WCAG 1.4.11 (3:1).
      const tint = value(LIGHT, `--color-vital-${name}-tint`);
      expect(contrastRatio(colour, tint), name).toBeGreaterThanOrEqual(3);
    }
  });

  it("DS-01 keeps the text readable on every state tint in both sets", () => {
    for (const set of [DARK, LIGHT]) {
      for (const tint of ["accent", "ok", "warn", "danger"]) {
        expect(
          contrastRatio(value(set, "--color-text"), value(set, `--color-${tint}-tint`)),
          tint,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("DS-04 has no root font size rule and keeps the three custom media", () => {
    expect(tokensCss).not.toMatch(/font-size:\s*125%/u);
    expect(tokensCss).not.toMatch(/:root\s*\{[^}]*\n\s*font-size:/u);
    expect(tokensCss).not.toContain("@media (--large)");
    for (const line of [
      "@custom-media --split (min-width: 1100px);",
      "@custom-media --wide (min-width: 1360px);",
      "@custom-media --large (min-width: 1600px);",
    ]) {
      expect(tokensCss).toContain(line);
    }
  });
});

describe("paper tokens", () => {
  const NAMES = [
    "--color-paper",
    "--color-ink",
    "--color-on-ink",
    "--color-ink-muted",
    "--color-hairline",
    "--color-field-border",
    "--color-error",
    "--color-disabled-surface",
  ];

  it("LK-01 declares the eight paper colours in both colour sets", () => {
    for (const name of NAMES) {
      expect(value(DARK, name), name).toMatch(/^#[\da-f]{6}$/u);
      expect(value(LIGHT, name), name).toMatch(/^#[\da-f]{6}$/u);
    }
  });

  it("LK-01 gives the light set black on white", () => {
    expect(value(LIGHT, "--color-paper")).toBe("#ffffff");
    expect(value(LIGHT, "--color-ink")).toBe("#111111");
    expect(value(LIGHT, "--color-on-ink")).toBe("#ffffff");
    expect(value(LIGHT, "--color-ink-muted")).toBe("#374151");
    expect(value(LIGHT, "--color-hairline")).toBe("#d1d5db");
    expect(value(LIGHT, "--color-field-border")).toBe("#6b7280");
    expect(value(LIGHT, "--color-error")).toBe("#b42318");
    expect(value(LIGHT, "--color-disabled-surface")).toBe("#f3f4f6");
  });

  it("LK-01 inverts the look in the dark set: light ink on a near-black paper", () => {
    expect(value(DARK, "--color-paper")).toBe("#0e1013");
    expect(value(DARK, "--color-ink")).toBe("#f1f3f5");
    expect(value(DARK, "--color-on-ink")).toBe("#111111");
  });

  it("LK-01 declares the shared focus ring as 3 px with a 2 px offset", () => {
    const px = (name: string): number => Number.parseFloat(value(DARK, name)) * 16;
    expect(px("--focus-ring-width")).toBe(3);
    expect(px("--focus-ring-offset")).toBe(2);
  });

  it("LK-01 reaches 4.5:1 for ink, muted ink and error on the paper in both sets", () => {
    for (const set of [DARK, LIGHT]) {
      const paper = value(set, "--color-paper");
      for (const name of ["--color-ink", "--color-ink-muted", "--color-error"]) {
        expect(contrastRatio(value(set, name), paper), name).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("LK-01 reaches 4.5:1 for the label on a filled control and for muted ink on the disabled surface", () => {
    for (const set of [DARK, LIGHT]) {
      expect(
        contrastRatio(value(set, "--color-on-ink"), value(set, "--color-ink")),
      ).toBeGreaterThanOrEqual(4.5);
      expect(
        contrastRatio(value(set, "--color-ink-muted"), value(set, "--color-disabled-surface")),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("LK-01 reaches 3:1 for the field border, which carries the shape of the field, on the paper", () => {
    for (const set of [DARK, LIGHT]) {
      expect(
        contrastRatio(value(set, "--color-field-border"), value(set, "--color-paper")),
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it("LK-01 reaches 3:1 for the error border and the ink ring on the paper in both sets", () => {
    for (const set of [DARK, LIGHT]) {
      const paper = value(set, "--color-paper");
      expect(contrastRatio(value(set, "--color-error"), paper)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(value(set, "--color-ink"), paper)).toBeGreaterThanOrEqual(3);
    }
  });
});
