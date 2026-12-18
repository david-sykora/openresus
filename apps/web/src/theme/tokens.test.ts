import { describe, expect, it } from "vitest";

import tokensCss from "../styles/tokens.css?raw";
import { contrastRatio } from "../ui/contrast.test-support.js";

/** The declarations of the first rule that starts with `selector`, as name to value. */
function block(css: string, selector: string): ReadonlyMap<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) {
    throw new Error(`${selector} is missing from tokens.css`);
  }
  const end = css.indexOf("\n}", start);
  const values = new Map<string, string>();
  for (const line of css.slice(start, end).split("\n")) {
    const match = /^\s*(--[\w-]+):\s*(.+?);\s*$/u.exec(line);
    if (match?.[1] !== undefined && match[2] !== undefined) {
      values.set(match[1], match[2]);
    }
  }
  return values;
}

const DARK = block(tokensCss, ":root");
const LIGHT = block(tokensCss, ':root[data-theme="light"]');

function token(set: ReadonlyMap<string, string>, name: string): string {
  const value = set.get(name);
  if (value === undefined) {
    throw new Error(`${name} is missing`);
  }
  return value;
}

describe("light and dark token sets", () => {
  it("keeps the dark values on :root", () => {
    expect(token(DARK, "--color-bg")).toBe("#111417");
    expect(token(DARK, "--color-surface")).toBe("#1b2025");
    expect(token(DARK, "--color-text")).toBe("#f1f3f5");
    expect(token(DARK, "--color-focus")).toBe("#ffd166");
  });

  it("gives the light set its own values", () => {
    const expected: Readonly<Record<string, string>> = {
      "--color-bg": "#f3f5f7",
      "--color-surface": "#ffffff",
      "--color-raised": "#eef1f4",
      "--color-line": "#d3d9df",
      "--color-border": "#76808b",
      "--color-text": "#14181c",
      "--color-muted": "#4a545e",
      "--color-selected-bg": "#e3ebfb",
      "--color-selected-text": "#1d4aa8",
      "--color-danger": "#b3261e",
      "--color-focus": "#2457c5",
    };
    for (const [name, value] of Object.entries(expected)) {
      expect(token(LIGHT, name)).toBe(value);
    }
  });

  it("the light set redefines only colour and shadow tokens that exist in the dark set", () => {
    for (const name of LIGHT.keys()) {
      expect(name.startsWith("--color-") || name === "--shadow-card").toBe(true);
      expect(DARK.has(name)).toBe(true);
    }
  });

  it("defines the accent, soft and shadow tokens in both sets", () => {
    expect(token(DARK, "--color-accent")).toBe("#7aa2ff");
    expect(token(LIGHT, "--color-accent")).toBe("#2457c5");
    expect(token(DARK, "--color-accent-text")).toBe("#0f1215");
    expect(token(LIGHT, "--color-accent-text")).toBe("#ffffff");
    expect(token(DARK, "--color-soft")).toBe("#20252b");
    expect(token(LIGHT, "--color-soft")).toBe("#eef1f4");
    expect(token(DARK, "--shadow-card")).toBe("0 20px 40px -24px #000a");
    expect(token(LIGHT, "--shadow-card")).toBe("0 20px 40px -24px #14181c33");
  });

  it("gives the unlisted colours of the two pages a light value of their own", () => {
    for (const name of [
      "--color-warn",
      "--color-ok",
      "--color-page-background",
      "--color-overlay-background",
      "--color-modal-scrim",
    ]) {
      expect(token(LIGHT, name)).not.toBe(token(DARK, name));
    }
  });

  it("reaches 4.5:1 for text colours on the three light surfaces", () => {
    const surfaces = ["--color-bg", "--color-surface", "--color-raised"] as const;
    const texts = [
      "--color-text",
      "--color-muted",
      "--color-danger",
      "--color-warn",
      "--color-ok",
      "--color-focus",
      "--color-accent",
    ] as const;
    for (const text of texts) {
      for (const surface of surfaces) {
        expect(contrastRatio(token(LIGHT, text), token(LIGHT, surface))).toBeGreaterThanOrEqual(
          4.5,
        );
      }
    }
  });

  it("reaches 3:1 for the border and 4.5:1 for the selected and accent colours", () => {
    for (const surface of ["--color-bg", "--color-surface", "--color-raised"]) {
      expect(
        contrastRatio(token(LIGHT, "--color-border"), token(LIGHT, surface)),
      ).toBeGreaterThanOrEqual(3);
    }
    expect(
      contrastRatio(token(LIGHT, "--color-selected-text"), token(LIGHT, "--color-selected-bg")),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(token(LIGHT, "--color-accent-text"), token(LIGHT, "--color-accent")),
    ).toBeGreaterThanOrEqual(4.5);
    expect(
      contrastRatio(token(DARK, "--color-accent-text"), token(DARK, "--color-accent")),
    ).toBeGreaterThanOrEqual(4.5);
  });
});
