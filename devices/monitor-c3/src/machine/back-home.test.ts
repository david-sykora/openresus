import { describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  hold,
  inState,
  powerOn,
  press,
  release,
  rotate,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { TEST_HOOKS } from "./hooks.test-support.js";
import { menuModelOf } from "./selectors/menu-model.js";

import type { Harness } from "./harness.test-support.js";

type MenuState = "idle" | "highlight" | "contextMenu" | "contextEdit" | "mainMenu" | "subMenu";

function started(key: "on" | "aed" | "manual" = "on"): Harness {
  const harness = startMachine({ hooks: TEST_HOOKS });
  powerOn(harness, key);
  return harness;
}

function menuIs(harness: Harness, state: MenuState): boolean {
  return inState(harness, { on: { ui: { menu: state } } });
}

/** Builds each menu state of the monitoring mode. */
function open(harness: Harness, state: Exclude<MenuState, "idle">): void {
  switch (state) {
    case "highlight":
      rotate(harness, 1);
      return;
    case "contextMenu":
      rotate(harness, 1);
      dialPress(harness);
      return;
    case "contextEdit":
      rotate(harness, 1);
      dialPress(harness);
      rotate(harness, 1, 2);
      dialPress(harness);
      rotate(harness, 1);
      return;
    case "mainMenu":
      dialPress(harness);
      return;
    case "subMenu":
      dialPress(harness);
      rotate(harness, 1);
      dialPress(harness);
      return;
  }
}

describe("Back", () => {
  it("C3-CTL-022 C3-SCR-070 UI04 with a field highlighted and no menu it removes the highlight", () => {
    const harness = started();
    open(harness, "highlight");
    click(harness, "back");
    expect(menuIs(harness, "idle")).toBe(true);
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-SCR-070 UI14 in a row being edited it leaves editing and the value stays as before the edit", () => {
    const harness = started();
    open(harness, "contextEdit");
    click(harness, "back");
    expect(menuIs(harness, "contextMenu")).toBe(true);
    const model = menuModelOf(snapshotOf(harness));
    expect(model?.kind === "context" ? model.rows[2]?.valueIndex : undefined).toBe(1);
  });

  it("C3-SCR-070 UI15 in a context menu it closes the menu and the field stays highlighted", () => {
    const harness = started();
    open(harness, "contextMenu");
    click(harness, "back");
    expect(menuIs(harness, "highlight")).toBe(true);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
  });

  it("C3-SCR-070 UI21 in a submenu it returns to the main menu with its item highlighted", () => {
    const harness = started();
    open(harness, "subMenu");
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ kind: "sub", highlightedItem: 1 });
    click(harness, "back");
    expect(menuIs(harness, "mainMenu")).toBe(true);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ kind: "main", highlightedItem: 1 });
  });

  it("C3-SCR-070 UI18 in the main menu it closes the main menu", () => {
    const harness = started();
    open(harness, "mainMenu");
    click(harness, "back");
    expect(menuIs(harness, "idle")).toBe(true);
  });

  it("C3-SCR-070 C3-CTL-022 with nothing open it has no effect, in every mode", () => {
    for (const key of ["on", "aed", "manual"] as const) {
      const harness = started(key);
      const before = snapshotOf(harness).value;
      click(harness, "back");
      expect(snapshotOf(harness).value).toEqual(before);
      expect(snapshotOf(harness).context.ui).toMatchObject({
        highlight: undefined,
        menu: undefined,
      });
    }
  });
});

describe("Home", () => {
  it.each(["highlight", "contextMenu", "contextEdit", "mainMenu", "subMenu"] as const)(
    "C3-CTL-023 C3-SCR-071 UI23 a short press of Home closes the %s state at once, discards an unconfirmed value and removes the highlight",
    (state) => {
      const harness = started();
      open(harness, state);
      click(harness, "home");
      expect(menuIs(harness, "idle")).toBe(true);
      expect(snapshotOf(harness).context.ui).toMatchObject({
        highlight: undefined,
        menu: undefined,
        list: undefined,
        softkeyMenu: undefined,
      });
    },
  );

  it("C3-SCR-071 keeps the mode: Home never changes it", () => {
    for (const key of ["on", "aed", "manual"] as const) {
      const harness = started(key);
      const mode = snapshotOf(harness).context.mode;
      rotate(harness, 1);
      click(harness, "home");
      expect(snapshotOf(harness).context.mode).toBe(mode);
    }
  });

  it("C3-CTL-023 C3-CTL-054 runs the short function at the release, not at the press", () => {
    const harness = started();
    rotate(harness, 1);
    press(harness, "home");
    expect(menuIs(harness, "highlight")).toBe(true);
    release(harness, "home");
    expect(menuIs(harness, "idle")).toBe(true);
  });

  it("C3-SCR-071 UI39 a Home key held 3 s does not run the short function: menus stay as they are and the release does nothing (the notice at the threshold, NI07, is in not-implemented.test.ts)", () => {
    const harness = started();
    open(harness, "contextMenu");
    press(harness, "home");
    harness.clock.advanceBy(3000);
    expect(menuIs(harness, "contextMenu")).toBe(true);
    release(harness, "home");
    expect(menuIs(harness, "contextMenu")).toBe(true);
  });

  it("C3-SCR-071 with nothing open it has no effect", () => {
    const harness = started();
    const before = snapshotOf(harness).value;
    click(harness, "home");
    expect(snapshotOf(harness).value).toEqual(before);
  });
});

describe("Monitor", () => {
  it.each(["highlight", "contextMenu", "contextEdit", "mainMenu", "subMenu"] as const)(
    "C3-CTL-017 UI32 a short press of Monitor in monitoring mode closes the %s state and removes the highlight",
    (state) => {
      const harness = started();
      open(harness, state);
      click(harness, "monitor");
      expect(menuIs(harness, "idle")).toBe(true);
      expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    },
  );

  it("C3-CTL-017 with nothing open a short press of Monitor in monitoring mode has no effect", () => {
    const harness = started();
    const before = snapshotOf(harness).value;
    click(harness, "monitor");
    expect(snapshotOf(harness).value).toEqual(before);
  });

  it("C3-CTL-017 UI40 in AED and manual mode a short press closes an open menu and selects monitoring mode", () => {
    for (const key of ["aed", "manual"] as const) {
      const harness = started(key);
      rotate(harness, 1);
      dialPress(harness);
      click(harness, "monitor");
      expect(menuIs(harness, "idle")).toBe(true);
      expect(inState(harness, { on: { mode: "monitoring" } })).toBe(true);
    }
  });

  it("C3-CTL-054 a Monitor key held 3 s closes no menu: the hold toggles the palette and the release does nothing", () => {
    const harness = started();
    open(harness, "contextMenu");
    hold(harness, "monitor", 3000);
    expect(menuIs(harness, "contextMenu")).toBe(true);
  });
});

describe("the other states of the menu engine", () => {
  it("C3-SCR-073 one menu at a time: a menu state excludes every other", () => {
    const harness = started();
    open(harness, "mainMenu");
    const ui = snapshotOf(harness).context.ui;
    expect([ui.menu, ui.softkeyMenu, ui.highlight].filter((open) => open !== undefined)).toEqual(
      [],
    );
    expect(ui.list).toBeDefined();
  });

  it("C3-SCR-070 UI22 closes the main menu and the submenu 30 s after the last input", () => {
    const harness = started();
    open(harness, "subMenu");
    harness.clock.advanceBy(29_999);
    expect(menuIs(harness, "subMenu")).toBe(true);
    harness.clock.advanceBy(1);
    expect(menuIs(harness, "idle")).toBe(true);
  });

  it("C3-SCR-061 UI05 UI16 UI17 UI19 UI20 opens the main menu with the first item, wraps, opens a submenu and shows the notice on an entry", () => {
    const harness = started();
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ kind: "main", highlightedItem: 0 });
    rotate(harness, -1);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ highlightedItem: 2 });
    rotate(harness, 1);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ highlightedItem: 0 });
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({
      kind: "sub",
      highlightedItem: 0,
      highlightedEntry: 0,
    });
    rotate(harness, -1);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ highlightedEntry: 1 });
    harness.events.length = 0;
    dialPress(harness);
    expect(harness.events).toContain("notice.show");
    expect(menuIs(harness, "subMenu")).toBe(true);
  });

  it("C3-CTL-035 does not open the main menu when no field is highlighted but the area defines none: the default hooks have no main menu", () => {
    const harness = startMachine();
    powerOn(harness);
    dialPress(harness);
    expect(menuIs(harness, "idle")).toBe(true);
  });
});
