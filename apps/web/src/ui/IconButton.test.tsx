import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import { IconButton } from "./IconButton.js";
import STYLES from "./IconButton.module.css?raw";
import { SlidersIcon } from "./run-icons.js";

afterEach(() => {
  cleanup();
});

describe("IconButton", () => {
  it("PV-04 is named by its label, the icon is decorative, and it calls onClick", () => {
    const onClick = vi.fn();
    render(() => (
      <IconButton label="Monitor settings" onClick={onClick}>
        {"⚙"}
      </IconButton>
    ));
    const button = screen.getByRole("button", { name: "Monitor settings" });
    expect(button.querySelector("[aria-hidden='true']")?.textContent).toBe("⚙");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("PV-04 does not react while disabled and is a 44 px target", () => {
    const onClick = vi.fn();
    render(() => (
      <IconButton label="Monitor settings" disabled onClick={onClick}>
        {"⚙"}
      </IconButton>
    ));
    fireEvent.click(screen.getByRole("button", { name: "Monitor settings" }));
    expect(onClick).not.toHaveBeenCalled();
    const rule = declarationsOf(STYLES, ".button");
    expect(rule.get("min-width")).toBe("var(--target-min)");
    expect(rule.get("min-height")).toBe("var(--target-min)");
  });
});

describe("MX-07 compact IconButton", () => {
  it("MX-07 is named by its label and the sliders icon is decorative", () => {
    const onClick = vi.fn();
    render(() => (
      <IconButton size="compact" label="Advanced settings of heart rate" onClick={onClick}>
        <SlidersIcon size={18} />
      </IconButton>
    ));
    const button = screen.getByRole("button", { name: "Advanced settings of heart rate" });
    expect(button.className).toContain("compact");
    const icon = button.querySelector("svg[data-icon='sliders']");
    expect(icon?.getAttribute("aria-hidden")).toBe("true");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("MX-07 keeps the default size without the prop", () => {
    render(() => (
      <IconButton label="Monitor settings" onClick={vi.fn()}>
        {"⚙"}
      </IconButton>
    ));
    expect(screen.getByRole("button").className).not.toContain("compact");
  });

  it("MX-07 is a 32 x 28 px box with a pseudo element that makes the target 44 x 44 px", () => {
    const box = declarationsOf(STYLES, ".compact");
    expect(box.get("width")).toBe("2rem");
    expect(box.get("min-width")).toBe("2rem");
    expect(box.get("height")).toBe("1.75rem");
    expect(box.get("min-height")).toBe("1.75rem");
    expect(box.get("position")).toBe("relative");
    // The padding box is 30 x 26 px (a 1 px border): 30 + 2 x 7 = 44 px wide, 26 + 2 x 9 = 44 px high.
    const target = declarationsOf(STYLES, ".compact::after");
    expect(target.get("inset")).toBe("-0.5625rem -0.4375rem");
    expect(target.get("content")).toBe('""');
  });

  it("MX-07 does not react while disabled", () => {
    const onClick = vi.fn();
    render(() => (
      <IconButton size="compact" label="Advanced" disabled onClick={onClick}>
        <SlidersIcon />
      </IconButton>
    ));
    fireEvent.click(screen.getByRole("button", { name: "Advanced" }));
    expect(onClick).not.toHaveBeenCalled();
  });
});
