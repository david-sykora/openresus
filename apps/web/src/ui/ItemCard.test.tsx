import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { ItemCard } from "./ItemCard.js";
import STYLES from "./ItemCard.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("ItemCard", () => {
  it("UI-29 is a named group on the surface with the hairline edge and the card padding", () => {
    render(() => <ItemCard label="MonitorL15">{"content"}</ItemCard>);
    const card = screen.getByRole("group", { name: "MonitorL15" });
    expect(card.textContent).toBe("content");
    const rule = declarationsOf(STYLES, ".card");
    expect(rule.get("background-color")).toBe("var(--color-surface)");
    expect(rule.get("border")).toBe("var(--border-width) solid var(--color-border)");
    expect(rule.get("border-radius")).toBe("var(--radius-sm)");
    expect(rule.get("padding")).toBe("var(--app-space-3)");
  });

  it("PV-04 marks the chosen card with the accent edge and PV-07 draws an empty slot dashed", () => {
    render(() => (
      <>
        <ItemCard selected label="Chosen">
          {"a"}
        </ItemCard>
        <ItemCard dashed label="Empty">
          {"b"}
        </ItemCard>
        <ItemCard label="Plain">{"c"}</ItemCard>
      </>
    ));
    expect(screen.getByRole("group", { name: "Chosen" }).className).toContain("selected");
    expect(screen.getByRole("group", { name: "Chosen" }).getAttribute("data-selected")).toBe(
      "true",
    );
    expect(screen.getByRole("group", { name: "Empty" }).className).toContain("dashed");
    expect(screen.getByRole("group", { name: "Empty" }).getAttribute("data-empty")).toBe("true");
    expect(screen.getByRole("group", { name: "Plain" }).getAttribute("data-empty")).toBeNull();
    expect(screen.getByRole("group", { name: "Plain" }).className).not.toMatch(/selected|dashed/u);
    expect(declarationsOf(STYLES, ".selected").get("border-color")).toBe("var(--color-accent)");
    expect(declarationsOf(STYLES, ".dashed").get("border-style")).toBe("dashed");
    expect(declarationsOf(STYLES, ".dashed").get("background-color")).toBe("transparent");
  });
});
