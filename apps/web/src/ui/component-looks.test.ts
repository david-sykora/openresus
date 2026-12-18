import { describe, expect, it } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import BADGE from "./StatusBadge.module.css?raw";

const MODULES = import.meta.glob<string>("./*.module.css", {
  query: "?raw",
  import: "default",
  eager: true,
});

/** The text of `ui/<name>.module.css`. */
function css(name: string): string {
  const text = MODULES[`./${name}.module.css`];
  if (text === undefined) {
    throw new Error(`${name}.module.css is missing`);
  }
  return text;
}

describe("look of the base components", () => {
  it("draws a select on --color-bg with a hairline, --radius-sm and a muted label", () => {
    const select = css("Select");
    const control = declarationsOf(select, ".control");
    expect(control.get("background-color")).toBe("var(--color-bg)");
    expect(control.get("border")).toBe("var(--border-width) solid var(--color-border)");
    expect(control.get("border-radius")).toBe("var(--radius-sm)");
    const label = declarationsOf(select, ".label");
    expect(label.get("font-size")).toBe("var(--font-size-label)");
    expect(label.get("color")).toBe("var(--color-muted)");
  });

  it("draws the copy field like a select and its button on the surface", () => {
    const copy = css("CopyField");
    expect(declarationsOf(copy, ".control").get("background-color")).toBe("var(--color-bg)");
    expect(declarationsOf(copy, ".control").get("border-radius")).toBe("var(--radius-sm)");
    expect(declarationsOf(copy, ".label").get("font-size")).toBe("var(--font-size-label)");
    expect(declarationsOf(copy, ".label").get("color")).toBe("var(--color-muted)");
    expect(declarationsOf(copy, ".button").get("background-color")).toBe("var(--color-surface)");
  });

  it("draws stepper, menu button and theme toggle as surface buttons with --radius-sm", () => {
    const stepper = declarationsOf(css("Stepper"), ".control");
    const menu = declarationsOf(css("MenuButton"), ".button, .item");
    const toggle = declarationsOf(css("ThemeToggle"), ".toggle");
    for (const rule of [stepper, menu, toggle]) {
      expect(rule.get("background-color")).toBe("var(--color-surface)");
      expect(rule.get("border-radius")).toBe("var(--radius-sm)");
    }
  });

  it("draws a status badge as a pill with a dot and the state tint", () => {
    expect(declarationsOf(BADGE, ".badge").get("border-radius")).toBe("var(--radius-pill)");
    expect(declarationsOf(BADGE, ".badge").get("background-color")).toBe("var(--color-surface)");
    for (const tone of ["ok", "warn", "danger"]) {
      expect(declarationsOf(BADGE, `.${tone}`).get("background-color")).toBe(
        `var(--color-${tone}-tint)`,
      );
      expect(declarationsOf(BADGE, `.${tone} .dot`).get("background-color")).toBe(
        `var(--color-${tone})`,
      );
    }
    expect(declarationsOf(BADGE, ".dot").get("background-color")).toBe("var(--color-muted)");
  });

  it("makes menus, dialogs and sheets cards", () => {
    const card = declarationsOf(css("overlay"), ".panel, .dialog, .sheet");
    expect(card.get("border-radius")).toBe("var(--radius-card)");
    expect(card.get("border")).toBe("var(--border-width) solid var(--color-border)");
    expect(card.get("box-shadow")).toBe("var(--shadow-card)");
    const menu = declarationsOf(css("MenuButton"), ".menu");
    expect(menu.get("border-radius")).toBe("var(--radius-card)");
    expect(menu.get("box-shadow")).toBe("var(--shadow-card)");
  });

  it("uses no hairline made of the focus width and no old radius in any base component", () => {
    for (const name of [
      "Button",
      "Card",
      "CopyField",
      "ListRow",
      "MenuButton",
      "SegmentedControl",
      "Select",
      "StatusBadge",
      "Stepper",
      "Switch",
      "ThemeToggle",
      "overlay",
    ]) {
      const source = css(name);
      expect(source, name).not.toMatch(/border[\w-]*:[^;]*var\(--focus-width\)/u);
      expect(source, name).not.toContain("var(--radius)");
    }
  });
});
