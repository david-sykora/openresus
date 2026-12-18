import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { declarationsOf } from "../styles/css-rules.test-support.js";
import tokensCss from "../styles/tokens.css?raw";
import { SegmentedControl } from "./SegmentedControl.js";
import SEGMENTED from "./SegmentedControl.module.css?raw";

const OPTIONS = [
  { value: "adult", label: "Adult" },
  { value: "child", label: "Child" },
] as const;

afterEach(() => {
  cleanup();
});

describe("SegmentedControl", () => {
  it("shows the label above the options and hides it for a compact or hidden label", () => {
    render(() => (
      <div>
        <SegmentedControl label="Plain" value="adult" options={OPTIONS} onChange={vi.fn()} />
        <SegmentedControl
          label="Small"
          value="adult"
          options={OPTIONS}
          onChange={vi.fn()}
          compact
        />
        <SegmentedControl
          label="Quiet"
          value="adult"
          options={OPTIONS}
          onChange={vi.fn()}
          labelHidden
        />
      </div>
    ));
    expect(screen.getByText("Plain").className).toContain("legend");
    expect(screen.getByText("Plain").className).not.toContain("legendHidden");
    expect(screen.getByText("Small").className).toContain("legendHidden");
    expect(screen.getByText("Quiet").className).toContain("legendHidden");
  });

  it("marks the selected option", () => {
    render(() => (
      <SegmentedControl label="Mode" value="child" options={OPTIONS} onChange={vi.fn()} />
    ));
    expect(screen.getByRole("radio", { name: "Child" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "Adult" }).getAttribute("aria-checked")).toBe("false");
  });

  it("keeps the equal-width tab list with tabsId", () => {
    render(() => (
      <SegmentedControl
        label="Sections"
        value="adult"
        options={OPTIONS}
        onChange={vi.fn()}
        tabsId="sec"
      />
    ));
    expect(screen.getByRole("tablist", { name: "Sections" })).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Adult" }).getAttribute("aria-selected")).toBe("true");
  });

  it("renders the actions as buttons that are never selected and call their handler", () => {
    const lower = vi.fn();
    const raise = vi.fn();
    render(() => (
      <SegmentedControl
        label="Value"
        value=""
        options={[]}
        onChange={vi.fn()}
        actions={[
          { label: "Lower", onClick: lower },
          { label: "Raise", onClick: raise, disabled: true },
        ]}
      />
    ));
    const group = screen.getByRole("group", { name: "Value" });
    expect(group).toBeTruthy();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    const lowerButton = screen.getByRole("button", { name: "Lower" });
    expect(lowerButton.hasAttribute("aria-pressed")).toBe(false);
    expect(lowerButton.hasAttribute("aria-checked")).toBe(false);
    fireEvent.click(lowerButton);
    fireEvent.click(screen.getByRole("button", { name: "Raise" }));
    expect(lower).toHaveBeenCalledTimes(1);
    expect(raise).not.toHaveBeenCalled();
  });

  it("shows options and actions together without a duplicate group name", () => {
    render(() => (
      <SegmentedControl
        label="Mode"
        value="adult"
        options={OPTIONS}
        onChange={vi.fn()}
        actions={[{ label: "Reset", onClick: vi.fn() }]}
      />
    ));
    expect(screen.getAllByRole("radiogroup", { name: "Mode" })).toHaveLength(1);
    expect(screen.queryByRole("group", { name: "Mode" })).toBeNull();
    expect(screen.getByRole("button", { name: "Reset" })).toBeTruthy();
  });

  it("disables every action when the whole control is disabled", () => {
    render(() => (
      <SegmentedControl
        label="Value"
        value=""
        options={[]}
        onChange={vi.fn()}
        disabled
        actions={[{ label: "Reset", onClick: vi.fn() }]}
      />
    ));
    expect(screen.getByRole("button", { name: "Reset" }).hasAttribute("disabled")).toBe(true);
  });
});

function rootPx(name: string): number {
  const line = tokensCss.split("\n").find((candidate) => candidate.trim().startsWith(`${name}:`));
  return Number.parseFloat(line?.split(":")[1] ?? "NaN") * 16;
}

describe("SegmentedControl look", () => {
  it("draws the options as one joined control split by hairlines", () => {
    const strip = declarationsOf(SEGMENTED, ".options, .actions");
    expect(strip.get("display")).toBe("inline-flex");
    expect(strip.get("border")).toBe("var(--border-width) solid var(--color-border)");
    expect(strip.get("border-radius")).toBe("var(--radius-sm)");
    expect(declarationsOf(SEGMENTED, ".option").get("border-inline-start")).toBe(
      "var(--border-width) solid var(--color-line)",
    );
    expect(declarationsOf(SEGMENTED, ".option:first-child").get("border-inline-start")).toBe("0");
  });

  it("marks the selected option with the selection colours and a 2 px accent underline", () => {
    const selected = declarationsOf(
      SEGMENTED,
      '.option[aria-checked="true"], .option[aria-selected="true"]',
    );
    expect(selected.get("background-color")).toBe("var(--color-selected-bg)");
    expect(selected.get("color")).toBe("var(--color-selected-text)");
    expect(selected.get("box-shadow")).toBe("inset 0 -2px 0 var(--color-accent)");
  });

  it("is 36 px high when compact, 44 px otherwise, and uses the label font size", () => {
    expect(
      declarationsOf(SEGMENTED, ".groupCompact .options, .groupCompact .actions").get("height"),
    ).toBe("var(--control-sm)");
    expect(declarationsOf(SEGMENTED, ".groupCompact .option").get("font-size")).toBe(
      "var(--font-size-label)",
    );
    expect(rootPx("--control-sm")).toBe(36);
    expect(declarationsOf(SEGMENTED, ".options, .actions").get("min-height")).toBe(
      "var(--control-md)",
    );
    expect(rootPx("--control-md")).toBe(44);
  });

  it("keeps the equal-width tab list with tabsId", () => {
    expect(declarationsOf(SEGMENTED, ".groupTabs .option").get("flex")).toBe("1 1 0");
  });
});
