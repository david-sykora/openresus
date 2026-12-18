import { describe, expect, it } from "vitest";

import TOKENS from "../styles/tokens.css?raw";
import { PORTRAIT_MENU_BAR_PX } from "./menu-bar.js";
import BUTTON from "./MenuButton.module.css?raw";

const REM_PX = 16;

function tokenValue(name: string): string {
  const line = TOKENS.split("\n").find((candidate) => candidate.trim().startsWith(`${name}:`));
  if (line === undefined) {
    throw new Error(`The token ${name} is not defined`);
  }
  return line
    .slice(line.indexOf(":") + 1)
    .replace(";", "")
    .trim();
}

function toPx(value: string): number {
  return value.endsWith("rem") ? Number.parseFloat(value) * REM_PX : Number.parseFloat(value);
}

describe("the bar under the portrait stage", () => {
  it("DM-23 is the menu button (--control-md) plus --space-3 below and above it", () => {
    expect(PORTRAIT_MENU_BAR_PX).toBe(
      toPx(tokenValue("--control-md")) + 2 * toPx(tokenValue("--space-3")),
    );
    expect(PORTRAIT_MENU_BAR_PX).toBe(68);
  });

  it("DM-23 the button of the menu uses exactly those two tokens for its size and its corner", () => {
    expect(BUTTON).toContain("bottom: var(--space-3);");
    expect(BUTTON).toContain("left: var(--space-3);");
    expect(BUTTON).toContain("height: var(--control-md);");
  });
});
