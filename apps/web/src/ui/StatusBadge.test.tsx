import { cleanup, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { StatusBadge } from "./StatusBadge.js";
import BADGE from "./StatusBadge.module.css?raw";

afterEach(() => {
  cleanup();
});

describe("StatusBadge", () => {
  it("is a pill with the state word and a decorative leading dot", () => {
    const { container } = render(() => <StatusBadge tone="ok" label="Met" />);
    expect(screen.getByText("Met")).toBeTruthy();
    expect(container.querySelector("[aria-hidden='true']")).not.toBeNull();
  });

  it("gives every tone its class and none to neutral", () => {
    const { container } = render(() => (
      <div>
        <StatusBadge tone="neutral" label="Pending" />
        <StatusBadge tone="warn" label="Check" />
        <StatusBadge tone="danger" label="Not met" />
      </div>
    ));
    const badges = container.querySelectorAll("div > span");
    expect(badges[0]?.className).not.toMatch(/warn|danger|ok/u);
    expect(badges[1]?.className).toContain("warn");
    expect(badges[2]?.className).toContain("danger");
  });

  it("PV-04 draws the selected tone in the selection colours with an accent edge", () => {
    const { container } = render(() => <StatusBadge tone="selected" label="Controlling" />);
    expect(container.querySelector("span")?.className).toContain("selected");
    const rule = declarationsOf(BADGE, ".selected");
    expect(rule.get("color")).toBe("var(--color-selected-text)");
    expect(rule.get("background-color")).toBe("var(--color-selected-bg)");
    expect(rule.get("border-color")).toBe("var(--color-accent)");
  });
});
