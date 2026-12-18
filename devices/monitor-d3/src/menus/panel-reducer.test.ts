import { describe, expect, it } from "vitest";

import { FOOTER_EXIT, FOOTER_PREVIOUS } from "./menu-types.js";
import {
  CHEVRON_BOX_WIDTH,
  FOOTER_RULE,
  FOOTER_WHITE_LINE,
  GRID_TOP,
  controlBoxOf,
  footerBoxOf,
  itemBoxOf,
  itemHeightOf,
  listGeometryOf,
  pitchOf,
  rowCountOf,
  scrolledFirst,
} from "./panel-geometry.js";
import { focusOrderOf, openPanel, pressPanel, rotatePanel } from "./panel-reducer.js";
import {
  BOTTOM_MENU,
  DISABLED_MENU,
  EMPTY_MENU,
  ROOT_MENU,
  TEST_MENUS,
  testView,
} from "./test-menus.test-support.js";

import type { MenuDefinition, MenuItem, PanelState } from "./menu-types.js";

const VIEW = testView();
const VIEW3 = testView("monitor", 3);
const VIEW7 = testView("monitor", 7);

/** An item of a test menu by id; a missing one fails the test. */
function itemNamed(id: string, menu: MenuDefinition = ROOT_MENU): MenuItem {
  const item = menu.items.find((candidate) => candidate.id === id);
  if (item === undefined) {
    throw new Error(`The item ${id} is not in the menu ${menu.id}`);
  }
  return item;
}

/** The panel of a test menu, opened. */
function opened(id: string): PanelState {
  const panel = openPanel(TEST_MENUS, id, VIEW);
  if (panel === undefined) {
    throw new Error(`The menu ${id} did not open`);
  }
  return panel;
}

/** A panel moved to a control and, if wanted, in an edit. */
function atFocus(id: string, focus: string): PanelState {
  return { ...opened(id), focus };
}

describe("MonitorD3 menu panel geometry", () => {
  it.each([
    [3, 48, 40],
    [4, 36, 28],
    [5, 29, 21],
    [6, 24, 16],
    [1, 146, 138],
    [2, 73, 65],
  ])(
    "D3-SCR-068 n = %i rows in the taller column: pitch %i, items %i px high",
    (rows, pitch, height) => {
      expect(pitchOf(rows)).toBe(pitch);
      expect(itemHeightOf(rows)).toBe(height);
    },
  );

  it("D3-SCR-068 the first row starts at y 236, the columns are x 61..360 and x 421..720, the rows follow the pitch", () => {
    expect(GRID_TOP).toBe(236);
    expect(rowCountOf(ROOT_MENU.items)).toBe(3);
    expect(itemBoxOf(ROOT_MENU, itemNamed("run"))).toEqual({
      left: 61,
      top: 236,
      right: 360,
      bottom: 275,
    });
    expect(itemBoxOf(ROOT_MENU, itemNamed("list"))).toEqual({
      left: 421,
      top: 284,
      right: 720,
      bottom: 323,
    });
    expect(itemBoxOf(ROOT_MENU, itemNamed("marked")).top).toBe(332);
  });

  it("D3-SCR-069 a field's control starts at column left + 165 and ends at the column's right edge, as high as the item", () => {
    const box = { left: 421, top: 284, right: 720, bottom: 323 };
    expect(controlBoxOf(box)).toEqual({ left: 586, top: 284, right: 720, bottom: 323 });
    expect(CHEVRON_BOX_WIDTH).toBe(17);
  });

  it("D3-SCR-070 the footer: the rule x 13..788 at y 382 with a white line below it, Exit alone x 51..750 or Previous Menu x 32..385 and Exit x 416..771, y 388..419", () => {
    expect(FOOTER_RULE).toEqual({ left: 13, top: 382, right: 788, bottom: 382 });
    expect(FOOTER_WHITE_LINE).toEqual({ left: 13, top: 383, right: 788, bottom: 383 });
    expect(footerBoxOf("exit", FOOTER_EXIT)).toEqual({
      left: 51,
      top: 388,
      right: 750,
      bottom: 419,
    });
    expect(footerBoxOf("exit", FOOTER_PREVIOUS)).toBeUndefined();
    expect(footerBoxOf("previousExit", FOOTER_PREVIOUS)).toEqual({
      left: 32,
      top: 388,
      right: 385,
      bottom: 419,
    });
    expect(footerBoxOf("previousExit", FOOTER_EXIT)).toEqual({
      left: 416,
      top: 388,
      right: 771,
      bottom: 419,
    });
  });

  it("D3-SCR-073 a list opens directly below the control, as wide as it, rows as high as the control", () => {
    const control = { left: 586, top: 236, right: 720, bottom: 275 };
    const geometry = listGeometryOf(control, 3);
    expect(geometry).toMatchObject({ visible: 3, above: false, rowHeight: 40 });
    expect(geometry.box).toEqual({ left: 586, top: 276, right: 720, bottom: 395 });
  });

  it("D3-SCR-073 a list that would pass y 423 opens above the control; one that ends exactly on y 423 stays below", () => {
    const high = listGeometryOf({ left: 586, top: 332, right: 720, bottom: 371 }, 3);
    expect(high.above).toBe(true);
    expect(high.box.bottom).toBe(331);
    const exact = listGeometryOf({ left: 586, top: 274, right: 720, bottom: 303 }, 4);
    expect(exact.above).toBe(false);
    expect(exact.box.bottom).toBe(423);
    const one = listGeometryOf({ left: 586, top: 275, right: 720, bottom: 304 }, 4);
    expect(one.above).toBe(true);
    expect(one.box.top).toBe(155);
  });

  it("D3-SCR-073 at most 6 rows show and the window scrolls the least that keeps the highlight visible", () => {
    expect(listGeometryOf({ left: 0, top: 236, right: 9, bottom: 245 }, 9).visible).toBe(6);
    expect(scrolledFirst(0, 5, 6)).toBe(0);
    expect(scrolledFirst(0, 6, 6)).toBe(1);
    expect(scrolledFirst(1, 0, 6)).toBe(0);
    expect(scrolledFirst(2, 4, 6)).toBe(2);
  });
});

describe("MonitorD3 menu panel focus", () => {
  it("D3-SCR-071 a panel opens on its first item; the order is row by row (left item, then right item), then the footer", () => {
    expect(opened("root").focus).toBe("run");
    expect(focusOrderOf(ROOT_MENU, VIEW)).toEqual([
      "run",
      "sub",
      "off",
      "list",
      "marked",
      "number",
      FOOTER_PREVIOUS,
      FOOTER_EXIT,
    ]);
  });

  it("D3-SCR-071 a menu of the order columns goes down the left column, then the right one, then the footer", () => {
    const columns = { ...ROOT_MENU, order: "columns" as const };
    expect(focusOrderOf(columns, VIEW)).toEqual([
      "run",
      "off",
      "marked",
      "sub",
      "list",
      "number",
      FOOTER_PREVIOUS,
      FOOTER_EXIT,
    ]);
  });

  it("D3-SCR-069 a disabled item is skipped by the focus and a press on it does nothing", () => {
    expect(focusOrderOf(DISABLED_MENU, VIEW)).not.toContain("off");
    const forced = atFocus("disabled", "off");
    expect(pressPanel(TEST_MENUS, VIEW, forced)).toEqual({
      panel: forced,
      events: [],
      effect: false,
    });
  });

  it("D3-SCR-071 a shell without items opens on Exit, which is its only control", () => {
    expect(openPanel(TEST_MENUS, "empty", VIEW)?.focus).toBe(FOOTER_EXIT);
    expect(focusOrderOf(EMPTY_MENU, VIEW)).toEqual([FOOTER_EXIT]);
    const shell = opened("empty");
    expect(rotatePanel(TEST_MENUS, VIEW, shell, 1)).toEqual({
      panel: shell,
      events: [],
      effect: false,
    });
  });

  it("D3-SCR-071 a menu that is not in the catalogue does not open", () => {
    expect(openPanel(TEST_MENUS, "unknown", VIEW)).toBeUndefined();
  });

  it("D3-CTL-056 MN10 a detent moves the focus to the next or previous control and wraps at both ends", () => {
    const first = opened("root");
    expect(rotatePanel(TEST_MENUS, VIEW, first, 1).panel?.focus).toBe("sub");
    expect(rotatePanel(TEST_MENUS, VIEW, first, -1).panel?.focus).toBe(FOOTER_EXIT);
    const last = atFocus("root", FOOTER_EXIT);
    expect(rotatePanel(TEST_MENUS, VIEW, last, 1).panel?.focus).toBe("run");
    expect(rotatePanel(TEST_MENUS, VIEW, first, 1).effect).toBe(true);
  });
});

describe("MonitorD3 menu panel presses", () => {
  it("D3-SCR-072 MN11 a press on a button runs its function and the panel stays", () => {
    const panel = opened("root");
    expect(pressPanel(TEST_MENUS, VIEW, panel)).toEqual({
      panel,
      events: [{ type: "notice.show" }],
      effect: true,
    });
  });

  it("D3-SCR-072 MN12 a press on a >> item replaces the panel by its submenu with the focus on its first item", () => {
    const step = pressPanel(TEST_MENUS, VIEW, atFocus("root", "sub"));
    expect(step.panel).toMatchObject({ menu: "child", focus: "only", edit: undefined });
    expect(step.panel?.parents).toEqual([{ menu: "root", focus: "sub" }]);
  });

  it("D3-SCR-072 MN13 Previous Menu returns to the parent with the focus on the item that opened the submenu", () => {
    const child = pressPanel(TEST_MENUS, VIEW, atFocus("root", "sub")).panel;
    expect(child).toBeDefined();
    const back = pressPanel(TEST_MENUS, VIEW, {
      ...(child ?? opened("child")),
      focus: FOOTER_PREVIOUS,
    });
    expect(back.panel).toMatchObject({ menu: "root", focus: "sub", parents: [] });
    expect(back.effect).toBe(true);
  });

  it("D3-SCR-072 MN20 a press on Exit closes the panel", () => {
    expect(pressPanel(TEST_MENUS, VIEW, atFocus("root", FOOTER_EXIT))).toEqual({
      panel: undefined,
      events: [],
      effect: true,
    });
  });

  it("D3-OPT-060 D3-OPT-061 D3-OPT-062 a control marked notice shows the notice and changes nothing: not the setting, not the panel", () => {
    const panel = atFocus("root", "marked");
    expect(pressPanel(TEST_MENUS, VIEW, panel)).toEqual({
      panel,
      events: [{ type: "notice.show" }],
      effect: true,
    });
  });

  it("D3-OPT-060 a field marked notice does not enter edit", () => {
    const marked = {
      ...ROOT_MENU,
      id: "markedField",
      items: ROOT_MENU.items.map((item) => (item.id === "list" ? { ...item, notice: true } : item)),
    };
    const menus = new Map([["markedField", marked]]);
    const panel: PanelState = { menu: "markedField", focus: "list", edit: undefined, parents: [] };
    const step = pressPanel(menus, VIEW, panel);
    expect(step.panel?.edit).toBeUndefined();
    expect(step.events).toEqual([{ type: "notice.show" }]);
  });
});

describe("MonitorD3 menu panel drop-down edit", () => {
  it("D3-SCR-073 MN14 a press on a drop-down field opens the list on the current value", () => {
    const step = pressPanel(TEST_MENUS, VIEW3, atFocus("root", "list"));
    expect(step.panel?.edit).toEqual({ kind: "list", itemId: "list", index: 2, first: 0 });
    expect(step.events).toEqual([]);
    expect(step.effect).toBe(true);
  });

  it("D3-SCR-073 MN15 detents move the highlight without wrapping; at an end a detent has no effect", () => {
    const open = pressPanel(TEST_MENUS, VIEW3, atFocus("root", "list")).panel ?? opened("root");
    expect(rotatePanel(TEST_MENUS, VIEW, open, 1)).toEqual({
      panel: open,
      events: [],
      effect: false,
    });
    const up = rotatePanel(TEST_MENUS, VIEW, open, -1);
    expect(up.panel?.edit).toMatchObject({ index: 1 });
    expect(up.effect).toBe(true);
    const top: PanelState = { ...open, edit: { kind: "list", itemId: "list", index: 0, first: 0 } };
    expect(rotatePanel(TEST_MENUS, VIEW, top, -1).effect).toBe(false);
  });

  it("D3-SCR-073 MN16 a press applies the highlighted choice and closes the list", () => {
    const open: PanelState = {
      ...atFocus("root", "list"),
      edit: { kind: "list", itemId: "list", index: 0, first: 0 },
    };
    const step = pressPanel(TEST_MENUS, VIEW, open);
    expect(step.panel?.edit).toBeUndefined();
    expect(step.panel?.focus).toBe("list");
    expect(step.events).toEqual([
      { type: "trainee.settingsChanged", settings: { ...VIEW.settings, brightness: 1 } },
    ]);
  });

  it("D3-SCR-073 a list of 7 choices scrolls with the highlight: 6 rows show and the window moves at the 7th", () => {
    let panel = pressPanel(TEST_MENUS, VIEW7, atFocus("long", "seven")).panel ?? opened("long");
    expect(panel.edit).toMatchObject({ index: 6, first: 1 });
    for (let count = 0; count < 6; count += 1) {
      panel = rotatePanel(TEST_MENUS, VIEW, panel, -1).panel ?? panel;
    }
    expect(panel.edit).toMatchObject({ index: 0, first: 0 });
    for (let count = 0; count < 6; count += 1) {
      panel = rotatePanel(TEST_MENUS, VIEW, panel, 1).panel ?? panel;
    }
    expect(panel.edit).toMatchObject({ index: 6, first: 1 });
  });

  it("D3-SCR-073 a drop-down in the bottom row of the grid opens its list above", () => {
    const control = controlBoxOf(itemBoxOf(BOTTOM_MENU, itemNamed("last", BOTTOM_MENU)));
    expect(listGeometryOf(control, 3).above).toBe(true);
  });
});

describe("MonitorD3 menu panel numeric edit", () => {
  it("D3-SCR-074 MN17 a press on a numeric field enters edit on the value in force", () => {
    expect(pressPanel(TEST_MENUS, VIEW3, atFocus("root", "number")).panel?.edit).toEqual({
      kind: "number",
      itemId: "number",
      value: 3,
    });
  });

  it("D3-SCR-074 MN18 each detent is one step, no wrap, and stops at both ends of the range", () => {
    const edit = (value: number): PanelState => ({
      ...atFocus("root", "number"),
      edit: { kind: "number", itemId: "number", value },
    });
    expect(rotatePanel(TEST_MENUS, VIEW, edit(3), 1).panel?.edit).toMatchObject({ value: 4 });
    expect(rotatePanel(TEST_MENUS, VIEW, edit(3), -1).panel?.edit).toMatchObject({ value: 2 });
    expect(rotatePanel(TEST_MENUS, VIEW, edit(5), 1)).toMatchObject({ effect: false, events: [] });
    expect(rotatePanel(TEST_MENUS, VIEW, edit(0), -1)).toMatchObject({ effect: false, events: [] });
    expect(rotatePanel(TEST_MENUS, VIEW, edit(4), 1).panel?.edit).toMatchObject({ value: 5 });
    expect(rotatePanel(TEST_MENUS, VIEW, edit(1), -1).panel?.edit).toMatchObject({ value: 0 });
  });

  it("D3-SCR-074 MN19 a press applies the shown value and ends the edit; a detent applies nothing before it", () => {
    const edit: PanelState = {
      ...atFocus("root", "number"),
      edit: { kind: "number", itemId: "number", value: 3 },
    };
    expect(rotatePanel(TEST_MENUS, VIEW, edit, 1).events).toEqual([]);
    const step = pressPanel(TEST_MENUS, VIEW, edit);
    expect(step.panel?.edit).toBeUndefined();
    expect(step.events).toEqual([
      { type: "trainee.settingsChanged", settings: { ...VIEW.settings, brightness: 3 } },
    ]);
  });

  it("D3-SCR-074 a field whose owner applies at each detent applies the new value at every detent", () => {
    const live: PanelState = {
      ...atFocus("long", "live"),
      edit: { kind: "number", itemId: "live", value: 2 },
    };
    expect(rotatePanel(TEST_MENUS, VIEW, live, 1).events).toEqual([
      { type: "trainee.settingsChanged", settings: { ...VIEW.settings, brightness: 3 } },
    ]);
    expect(rotatePanel(TEST_MENUS, VIEW, live, -1).events).toEqual([
      { type: "trainee.settingsChanged", settings: { ...VIEW.settings, brightness: 1 } },
    ]);
  });
});
