import { cleanup, fireEvent, render, screen } from "@solidjs/testing-library";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MenuButton, placeMenuBox } from "./MenuButton.js";

import type { MenuBoxes } from "./MenuButton.js";

afterEach(() => {
  cleanup();
});

describe("MenuButton", () => {
  it("places the menu with position fixed and closes on Escape", async () => {
    render(() => (
      <div style={{ overflow: "hidden", height: "2rem" }}>
        <MenuButton
          label="More"
          menuId="more-menu"
          align="end"
          actions={[
            { id: "end", label: "End training", onSelect: (): void => undefined },
            { id: "rename", label: "Rename", onSelect: (): void => undefined },
          ]}
        />
      </div>
    ));
    const more = screen.getByRole("button", { name: "More" });
    fireEvent.click(more);
    const menu = screen.getByRole("menu");
    // jsdom does not apply CSS modules; placement still writes fixed coordinates.
    await vi.waitFor(() => {
      expect(menu.style.top.length).toBeGreaterThan(0);
      expect(menu.style.left.length).toBeGreaterThan(0);
    });
    const end = screen.getByRole("menuitem", { name: "End training" });
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(end);
    });
    fireEvent.keyDown(menu, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it("closes on a pointer outside the menu", () => {
    render(() => (
      <div>
        <button type="button">{"Outside"}</button>
        <MenuButton
          label="More"
          menuId="outside-menu"
          actions={[{ id: "end", label: "End training", onSelect: (): void => undefined }]}
        />
      </div>
    ));
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    expect(screen.getByRole("menu")).toBeTruthy();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Outside" }));
    expect(screen.queryByRole("menu")).toBeNull();
  });

  it("moves with arrows, selects an item, and closes on Tab", async () => {
    const onRename = vi.fn();
    render(() => (
      <MenuButton
        label="More"
        menuId="keys-menu"
        actions={[
          { id: "end", label: "End training", onSelect: (): void => undefined },
          { id: "rename", label: "Rename", onSelect: onRename },
        ]}
      />
    ));
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    const menu = screen.getByRole("menu");
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "End training" }));
    });
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(document.activeElement).toBe(screen.getByRole("menuitem", { name: "Rename" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    expect(onRename).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    await vi.waitFor(() => {
      expect(screen.getByRole("menu")).toBeTruthy();
    });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Tab" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
});

const VIEWPORT = { width: 1180, height: 820 };

function boxes(button: MenuBoxes["button"], menu = { width: 200, height: 300 }): MenuBoxes {
  return { button, menu, viewport: VIEWPORT };
}

describe("placeMenuBox", () => {
  it("FX-01 puts the menu below the button when it fits", () => {
    const button = { left: 100, right: 160, top: 10, bottom: 50 };
    expect(placeMenuBox(boxes(button), "start")).toEqual({
      left: 100,
      top: 50,
      maxHeight: undefined,
    });
  });

  it("FX-01 keeps the end edge of the menu on the end edge of the button", () => {
    const button = { left: 1100, right: 1160, top: 10, bottom: 50 };
    expect(placeMenuBox(boxes(button), "end").left).toBe(960);
  });

  it("FX-01 clamps a menu that crosses the right edge and one that crosses the left edge", () => {
    expect(placeMenuBox(boxes({ left: 1100, right: 1160, top: 0, bottom: 40 }), "start").left).toBe(
      980,
    );
    expect(placeMenuBox(boxes({ left: 0, right: 40, top: 0, bottom: 40 }), "end").left).toBe(0);
  });

  it("FX-01 opens above the button when the bottom edge would be crossed", () => {
    const placement = placeMenuBox(boxes({ left: 10, right: 60, top: 700, bottom: 740 }), "start");
    expect(placement.top).toBe(400);
    expect(placement.maxHeight).toBeUndefined();
  });

  it("FX-01 clamps to the window when it fits neither below nor above", () => {
    const tall = { width: 200, height: 600 };
    const placement = placeMenuBox(
      boxes({ left: 10, right: 60, top: 300, bottom: 340 }, tall),
      "start",
    );
    expect(placement).toEqual({ left: 10, top: 220, maxHeight: undefined });
  });

  it("FX-01 scrolls inside a menu taller than the window", () => {
    const placement = placeMenuBox(
      boxes({ left: 10, right: 60, top: 300, bottom: 340 }, { width: 200, height: 900 }),
      "start",
    );
    expect(placement).toEqual({ left: 10, top: 0, maxHeight: 820 });
  });

  it("FX-01 clamps both axes at once", () => {
    const placement = placeMenuBox(
      boxes({ left: 1150, right: 1180, top: 790, bottom: 820 }),
      "start",
    );
    expect(placement).toEqual({ left: 980, top: 490, maxHeight: undefined });
  });
});

describe("MenuButton accessible names", () => {
  it("FX-06 renders accessibleName as aria-label and keeps the label otherwise", () => {
    render(() => (
      <MenuButton
        label="Pick"
        menuId="names-menu"
        actions={[
          {
            id: "a",
            label: "Monitor \u27F2",
            accessibleName: "Monitor, swaps",
            onSelect: (): void => undefined,
          },
          { id: "b", label: "Plain", onSelect: (): void => undefined },
        ]}
      />
    ));
    fireEvent.click(screen.getByRole("button", { name: "Pick" }));
    const swap = screen.getByRole("menuitem", { name: "Monitor, swaps" });
    expect(swap.getAttribute("aria-label")).toBe("Monitor, swaps");
    expect(swap.textContent).toContain("Monitor");
    const plain = screen.getByRole("menuitem", { name: "Plain" });
    expect(plain.hasAttribute("aria-label")).toBe(false);
  });
});
