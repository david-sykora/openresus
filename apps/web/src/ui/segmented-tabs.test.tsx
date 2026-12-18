import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SegmentedControl, segmentPanelId, segmentTabId } from "./SegmentedControl.js";

import type { SegmentOption } from "./SegmentedControl.js";

afterEach(() => {
  cleanup();
});

const OPTIONS: readonly SegmentOption[] = [
  { value: "a", label: "Alpha" },
  { value: "b", label: "Beta" },
  { value: "c", label: "Gamma" },
];

function renderTabs(value: string, onChange = vi.fn(), options = OPTIONS): void {
  render(() => (
    <SegmentedControl
      label="Letters"
      tabsId="letters"
      value={value}
      options={options}
      onChange={onChange}
    />
  ));
}

describe("segmented control as a tab list", () => {
  it("is a tablist of tabs with ids, selection and the panel they control", () => {
    renderTabs("b");
    const list = screen.getByRole("tablist", { name: "Letters" });
    const tabs = screen.getAllByRole("tab");
    expect(list.contains(tabs[0] ?? null)).toBe(true);
    expect(tabs.map((tab) => tab.id)).toEqual(["letters-tab-a", "letters-tab-b", "letters-tab-c"]);
    expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual([
      "false",
      "true",
      "false",
    ]);
    expect(tabs.every((tab) => tab.getAttribute("aria-controls") === "letters-panel")).toBe(true);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(segmentTabId("letters", "b")).toBe("letters-tab-b");
    expect(segmentPanelId("letters")).toBe("letters-panel");
  });

  it("puts only the selected tab into the tab order", () => {
    renderTabs("c");
    expect(screen.getAllByRole("tab").map((tab) => tab.getAttribute("tabindex"))).toEqual([
      "-1",
      "-1",
      "0",
    ]);
  });

  it("moves the selection and the focus with the arrow keys, Home and End", () => {
    const onChange = vi.fn();
    renderTabs("a", onChange);
    const list = screen.getByRole("tablist");
    fireEvent.keyDown(list, { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("b");
    expect(document.activeElement?.id).toBe("letters-tab-b");
    fireEvent.keyDown(list, { key: "End" });
    expect(onChange).toHaveBeenLastCalledWith("c");
    expect(document.activeElement?.id).toBe("letters-tab-c");
    fireEvent.keyDown(list, { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("c");
  });

  it("wraps around at both ends", () => {
    const onChange = vi.fn();
    renderTabs("a", onChange);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowLeft" });
    expect(onChange).toHaveBeenLastCalledWith("c");
  });

  it("ignores other keys and a click selects the tab", () => {
    const onChange = vi.fn();
    renderTabs("a", onChange);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "x" });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("tab", { name: "Gamma" }));
    expect(onChange).toHaveBeenCalledWith("c");
  });

  it("skips a disabled tab with the arrow keys", () => {
    const onChange = vi.fn();
    renderTabs("a", onChange, [
      { value: "a", label: "Alpha" },
      { value: "b", label: "Beta", disabled: true },
      { value: "c", label: "Gamma" },
    ]);
    fireEvent.keyDown(screen.getByRole("tablist"), { key: "ArrowRight" });
    expect(onChange).toHaveBeenLastCalledWith("c");
  });

  it("keeps the radio group of a control without tabsId", () => {
    render(() => (
      <SegmentedControl label="Letters" value="a" options={OPTIONS} onChange={vi.fn()} />
    ));
    expect(screen.getByRole("radiogroup", { name: "Letters" })).toBeTruthy();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.getAllByRole("radio").every((radio) => radio.id === "")).toBe(true);
  });
});

describe("segmented control intent", () => {
  it("LN-22 reports an option when the pointer enters it or it gets the focus, and chooses nothing", () => {
    const onChange = vi.fn();
    const onIntent = vi.fn();
    render(() => (
      <SegmentedControl
        label="Letters"
        tabsId="letters"
        value="a"
        options={OPTIONS}
        onChange={onChange}
        onIntent={onIntent}
      />
    ));
    const [, beta, gamma] = screen.getAllByRole("tab");
    if (beta === undefined || gamma === undefined) {
      throw new Error("The tabs are missing.");
    }
    fireEvent.pointerEnter(beta);
    fireEvent.focus(gamma);
    expect(onIntent.mock.calls).toEqual([["b"], ["c"]]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("LN-22 a control without onIntent still works", () => {
    renderTabs("a");
    fireEvent.pointerEnter(screen.getAllByRole("tab")[1] ?? document.body);
    expect(screen.getAllByRole("tab")).toHaveLength(3);
  });
});
