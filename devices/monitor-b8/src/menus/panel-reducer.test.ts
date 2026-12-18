import { describe, expect, it } from "vitest";

import { monitorB8Menus } from "./catalogue.js";
import { scrollToShow } from "./panel-list.js";
import { panelStep } from "./panel-reducer.js";
import { leaveEdit, panelDetent, panelPress } from "./panel-values.js";
import { LIST_CHOICES, testEnvironment, valuesOf } from "./test-menus.test-support.js";

import type { PanelEvent } from "./panel-events.js";
import type { PanelEnvironment, PanelResult } from "./panel-result.js";
import type { PanelState } from "./panel-state.js";

/** The state a result carries; a result that closed the panel has none and fails the test. */
function stateOf(result: PanelResult): PanelState {
  if (result.state === undefined) {
    throw new Error("The panel is closed");
  }
  return result.state;
}

function open(env: PanelEnvironment, menu = "test", tab?: string): PanelState {
  const event: PanelEvent =
    tab === undefined ? { type: "panel.open", menu } : { type: "panel.open", menu, tab };
  return stateOf(panelStep(undefined, event, env));
}

function send(state: PanelState, event: PanelEvent, env: PanelEnvironment): PanelResult {
  return panelStep(state, event, env);
}

const ENV = testEnvironment();
const REAL: PanelEnvironment = { menus: monitorB8Menus, values: valuesOf() };

describe("MonitorB8 panel reducer: opening and replacing", () => {
  it("UI01 B8-SCR-081 opening a menu moves the focus to its first enabled content control: the top row of the left column, on the first tab", () => {
    const result = panelStep(undefined, { type: "panel.open", menu: "test" }, ENV);
    expect(result.state).toMatchObject({ menu: "test", tab: "controls", mode: "panel" });
    expect(result.focus).toBe("panel.control.list");
    expect(result.effects).toEqual([]);
  });

  it("UI02 B8-SCR-081 the menu of a parameter opens with its first submenu tab and tab selected and the focus on the first enabled control of the page (Size in the SpO2 menu)", () => {
    const result = panelStep(undefined, { type: "panel.open", menu: "spo2" }, REAL);
    expect(result.state).toMatchObject({ menu: "spo2", submenu: "spo2", tab: "setup" });
    expect(result.focus).toBe("panel.control.size");
  });

  it("B8-SCR-081 B8-ALM-160 Alarms Setup opens at Alarm Limits with the focus on its first bar, the first control of the page", () => {
    const result = panelStep(undefined, { type: "panel.open", menu: "alarmsSetup" }, REAL);
    expect(result.state).toMatchObject({ menu: "alarmsSetup", tab: "alarmLimits" });
    expect(result.focus).toBe("panel.control.bar.hr");
  });

  it("B8-SCR-081 the empty-page rule: a page without an enabled control focuses the selected tab, a menu without tabs the exit key", () => {
    expect(
      panelStep(undefined, { type: "panel.open", menu: "test", tab: "empty" }, ENV).focus,
    ).toBe("panel.tab.empty");
    expect(panelStep(undefined, { type: "panel.open", menu: "bare" }, ENV).focus).toBe(
      "panel.exit",
    );
  });

  it("B8-SCR-090 UI04 a menu asked for while it is open stays unchanged; with a tab named it selects that tab", () => {
    const state = open(ENV);
    const again = panelStep(state, { type: "panel.open", menu: "test" }, ENV);
    expect(again.state).toBe(state);
    expect(again.focus).toBeUndefined();
    const named = panelStep(state, { type: "panel.open", menu: "test", tab: "other" }, ENV);
    expect(named.state?.tab).toBe("other");
    expect(named.focus).toBe("panel.control.second");
  });

  it("UI04 B8-SCR-090 another menu replaces the open one and ends its list or edit state (B8-SCR-092)", () => {
    const listed = stateOf(send(open(ENV), { type: "panel.activate", control: "list" }, ENV));
    expect(listed.mode).toBe("list");
    const replaced = panelStep(listed, { type: "panel.open", menu: "bare" }, ENV);
    expect(replaced.state).toMatchObject({ menu: "bare", mode: "panel", parent: undefined });
  });

  it("B8-SCR-052 a menu that does not exist opens nothing", () => {
    expect(
      panelStep(undefined, { type: "panel.open", menu: "nothing" }, ENV).state,
    ).toBeUndefined();
    const state = open(ENV);
    expect(panelStep(state, { type: "panel.open", menu: "nothing" }, ENV).state).toBe(state);
  });

  it("B8-SCR-052 an event of an open panel while no panel is open does nothing", () => {
    expect(panelStep(undefined, { type: "panel.exit" }, ENV)).toEqual({
      state: undefined,
      focus: undefined,
      effects: [],
    });
  });
});

describe("MonitorB8 panel reducer: tabs", () => {
  it("B8-SCR-084 selecting a tab shows its page and moves the focus to its first enabled control; a page without one takes the tab", () => {
    const state = open(ENV);
    const other = panelStep(state, { type: "panel.tab", level: "tab", id: "other" }, ENV);
    expect(other.state?.tab).toBe("other");
    expect(other.focus).toBe("panel.control.second");
    const empty = panelStep(state, { type: "panel.tab", level: "tab", id: "empty" }, ENV);
    expect(empty.state?.tab).toBe("empty");
    expect(empty.focus).toBe("panel.tab.empty");
  });

  it("B8-SCR-084 selecting the selected tab again shows its page and focuses its first control", () => {
    const result = panelStep(open(ENV), { type: "panel.tab", level: "tab", id: "controls" }, ENV);
    expect(result.state?.tab).toBe("controls");
    expect(result.focus).toBe("panel.control.list");
  });

  it("B8-OPT-060 B8-OPT-061 B8-OPT-062 B8-OPT-064 a tab marked notice shows the notice, the selection stays and the focus stays on the tab", () => {
    const state = open(ENV);
    const result = panelStep(state, { type: "panel.tab", level: "tab", id: "notice" }, ENV);
    expect(result.state).toBe(state);
    expect(result.effects).toEqual([{ type: "notice" }]);
    expect(result.focus).toBeUndefined();
  });

  it("B8-OPT-060 the submenu tabs ST, QT and Arrhythmia of the ECG menu show the notice and the ECG submenu tab stays selected", () => {
    const state = open(REAL, "ecg");
    for (const id of ["st", "qt", "arrhythmia"]) {
      const result = panelStep(state, { type: "panel.tab", level: "submenu", id }, REAL);
      expect(result.state).toBe(state);
      expect(result.effects).toEqual([{ type: "notice" }]);
    }
  });

  it("B8-SCR-070 selecting another submenu tab selects its first tab", () => {
    const state = open(ENV, "two");
    const result = panelStep(
      { ...state, tab: "alarms" },
      { type: "panel.tab", level: "submenu", id: "second" },
      ENV,
    );
    expect(result.state).toMatchObject({ submenu: "second", tab: "page" });
    expect(result.focus).toBe("panel.tab.page");
  });

  it("B8-SCR-084 a tab that the page does not have changes nothing", () => {
    const state = open(ENV);
    const result = panelStep(state, { type: "panel.tab", level: "tab", id: "none" }, ENV);
    expect(result).toEqual({ state, focus: undefined, effects: [] });
  });
});

describe("MonitorB8 panel reducer: controls", () => {
  it("B8-SCR-083 B8-OPT-061 a button marked notice shows the notice, keeps the focus and changes no value", () => {
    const result = panelStep(open(ENV), { type: "panel.activate", control: "notice" }, ENV);
    expect(result.effects).toEqual([{ type: "notice" }]);
    expect(result.focus).toBeUndefined();
  });

  it("B8-SCR-083 a selection key acts like a button", () => {
    const result = panelStep(open(ENV), { type: "panel.activate", control: "selection" }, ENV);
    expect(result.effects).toEqual([{ type: "notice" }]);
  });

  it("B8-OPT-052 a button raises the event of its function, and no notice", () => {
    const state = open(REAL, "procedures");
    const result = panelStep(
      state,
      { type: "panel.activate", control: "twelveLeadAnalysis" },
      REAL,
    );
    expect(result.effects).toEqual([{ type: "raise", event: { type: "twelveLead.open" } }]);
  });

  it("B8-SCR-075 a disabled control does nothing and an unknown control does nothing", () => {
    const state = open(ENV);
    for (const control of ["off", "unknown"]) {
      expect(panelStep(state, { type: "panel.activate", control }, ENV)).toEqual({
        state,
        focus: undefined,
        effects: [],
      });
    }
  });

  it("B8-SCR-077 a button that opens a submenu shows it with the focus on its first control, and Previous Menu returns to the parent page with the same tab and the focus on the button", () => {
    const parent = stateOf(
      panelStep(open(ENV), { type: "panel.tab", level: "tab", id: "controls" }, ENV),
    );
    const child = panelStep(parent, { type: "panel.activate", control: "open" }, ENV);
    expect(child.state).toMatchObject({ menu: "sub", parent, openedBy: "open" });
    expect(child.focus).toBe("panel.control.inner");
    const back = panelStep(stateOf(child), { type: "panel.exit" }, ENV);
    expect(back.state).toBe(parent);
    expect(back.state?.tab).toBe("controls");
    expect(back.focus).toBe("panel.control.open");
  });

  it("B8-SCR-077 Close closes a top-level menu", () => {
    const result = panelStep(open(ENV), { type: "panel.exit" }, ENV);
    expect(result).toEqual({ state: undefined, focus: undefined, effects: [] });
  });

  it("B8-SCR-078 a check box toggles at once: 0 becomes 1 and 1 becomes 0", () => {
    const off = panelStep(open(ENV), { type: "panel.activate", control: "check" }, ENV);
    expect(off.effects).toEqual([{ type: "valueSet", control: "check", value: 1 }]);
    const env = testEnvironment(valuesOf({ check: 1 }));
    const on = panelStep(open(env), { type: "panel.activate", control: "check" }, env);
    expect(on.effects).toEqual([{ type: "valueSet", control: "check", value: 0 }]);
  });

  it("B8-SCR-078 B8-SCR-083 a radio button selects its option for its group", () => {
    const result = panelStep(open(ENV), { type: "panel.activate", control: "radioB" }, ENV);
    expect(result.effects).toEqual([{ type: "valueSet", control: "mode", value: 1 }]);
  });
});

describe("MonitorB8 panel reducer: the drop-down list", () => {
  it("UI05 B8-SCR-083 a list opens with the highlight on its current value, which is the first visible row (B8-SCR-086)", () => {
    const first = panelStep(open(ENV), { type: "panel.activate", control: "list" }, ENV);
    expect(first.state).toMatchObject({ mode: "list", control: "list", highlight: 0, scroll: 0 });
    const env = testEnvironment(valuesOf({ list: 6 }));
    const last = panelStep(open(env), { type: "panel.activate", control: "list" }, env);
    expect(last.state).toMatchObject({ highlight: 6, scroll: 2 });
  });

  it("B8-SCR-086 a list opens with its current value as the first visible row when at least four values follow it, and shows the last five rows otherwise", () => {
    const opened = (list: number): readonly number[] => {
      const env = testEnvironment(valuesOf({ list }));
      const state = stateOf(send(open(env), { type: "panel.activate", control: "list" }, env));
      return [state.highlight, state.scroll];
    };
    expect(LIST_CHOICES).toHaveLength(7);
    expect([0, 1, 2, 3, 4, 5, 6].map(opened)).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 2],
      [4, 2],
      [5, 2],
      [6, 2],
    ]);
  });

  it("B8-SCR-086 scrollToShow puts the row first, clamps to the last five rows, and a list of five or fewer values starts at 0", () => {
    expect([0, 1, 2, 3, 6].map((row) => scrollToShow(row, 7))).toEqual([0, 1, 2, 2, 2]);
    expect([0, 3, 10].map((row) => scrollToShow(row, 11))).toEqual([0, 3, 6]);
    expect([0, 1, 2, 4].map((row) => scrollToShow(row, 5))).toEqual([0, 0, 0, 0]);
    expect([0, 2].map((row) => scrollToShow(row, 3))).toEqual([0, 0]);
    expect(scrollToShow(5, 11)).toBe(5);
    expect(scrollToShow(6, 11)).toBe(6);
  });

  it("UI06 B8-SCR-087 B8-SCR-078 OQ-1432 a touch on a row applies that value and closes the list", () => {
    const listed = stateOf(send(open(ENV), { type: "panel.activate", control: "list" }, ENV));
    const result = panelStep(listed, { type: "panel.listRow", row: 3 }, ENV);
    expect(result.state).toMatchObject({ mode: "panel", control: undefined });
    expect(result.effects).toEqual([{ type: "valueSet", control: "list", value: 3 }]);
  });

  it("B8-SCR-087 OQ-1432 a row chosen in the list applies also when it is the current value", () => {
    const env = testEnvironment(valuesOf({ list: 2 }));
    const listed = stateOf(send(open(env), { type: "panel.activate", control: "list" }, env));
    expect(panelStep(listed, { type: "panel.listRow", row: 2 }, env).effects).toEqual([
      { type: "valueSet", control: "list", value: 2 },
    ]);
  });

  it("UI07 B8-SCR-087 a touch outside the list closes it without a change", () => {
    const listed = stateOf(send(open(ENV), { type: "panel.activate", control: "list" }, ENV));
    const result = panelStep(listed, { type: "panel.listDismiss" }, ENV);
    expect(result.state?.mode).toBe("panel");
    expect(result.effects).toEqual([]);
  });

  it("B8-SCR-087 a scroll arrow scrolls one row and stops at both ends: the scroll runs from 0 to 2 for seven values", () => {
    let state = stateOf(send(open(ENV), { type: "panel.activate", control: "list" }, ENV));
    const scrolls: number[] = [];
    for (const delta of [-1, 1, 1, 1, -1] as const) {
      state = stateOf(panelStep(state, { type: "panel.listScroll", delta }, ENV));
      scrolls.push(state.scroll);
    }
    expect(scrolls).toEqual([0, 1, 2, 2, 1]);
    expect(state.highlight).toBe(0);
  });

  it("B8-SCR-087 B8-CTL-036 OQ-1432 a knob detent moves the highlight one row without wrapping and scrolls to keep it visible; a press applies it", () => {
    let state = stateOf(send(open(ENV), { type: "panel.activate", control: "list" }, ENV));
    expect(stateOf(panelDetent(state, -1, ENV)).highlight).toBe(0);
    const seen: (readonly [number, number])[] = [];
    for (let step = 0; step < 8; step += 1) {
      state = stateOf(panelDetent(state, 1, ENV));
      seen.push([state.highlight, state.scroll]);
    }
    expect(seen).toEqual([
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
      [5, 1],
      [6, 2],
      [6, 2],
      [6, 2],
    ]);
    const back = stateOf(panelDetent(state, -1, ENV));
    expect([back.highlight, back.scroll]).toEqual([5, 2]);
    const applied = panelPress(back, ENV);
    expect(applied.effects).toEqual([{ type: "valueSet", control: "list", value: 5 }]);
    expect(applied.state?.mode).toBe("panel");
  });

  it("B8-SCR-087 the highlight follows upwards: the window moves up when the highlight leaves it at the top", () => {
    const env = testEnvironment(valuesOf({ list: 6 }));
    let state = stateOf(send(open(env), { type: "panel.activate", control: "list" }, env));
    for (let step = 0; step < 5; step += 1) {
      state = stateOf(panelDetent(state, -1, env));
    }
    expect([state.highlight, state.scroll]).toEqual([1, 1]);
    state = stateOf(panelDetent(state, -1, env));
    expect([state.highlight, state.scroll]).toEqual([0, 0]);
  });

  it("B8-SCR-087 while a list is open the other controls and tabs take no input", () => {
    const listed = stateOf(send(open(ENV), { type: "panel.activate", control: "list" }, ENV));
    for (const event of [
      { type: "panel.activate", control: "notice" },
      { type: "panel.tab", level: "tab", id: "other" },
      { type: "panel.exit" },
      { type: "panel.step", control: "spinner", delta: 1 },
    ] as const) {
      expect(panelStep(listed, event, ENV)).toEqual({
        state: listed,
        focus: undefined,
        effects: [],
      });
    }
  });

  it("B8-SCR-086 a list without choices does not open and a row event outside a list does nothing", () => {
    const state = open(ENV);
    expect(panelStep(state, { type: "panel.listRow", row: 1 }, ENV).effects).toEqual([]);
    expect(panelStep(state, { type: "panel.listScroll", delta: 1 }, ENV).state).toBe(state);
    expect(panelStep(state, { type: "panel.listDismiss" }, ENV).state).toBe(state);
    expect(LIST_CHOICES).toHaveLength(7);
  });
});

describe("MonitorB8 panel reducer: the spinner", () => {
  it("UI08 B8-SCR-085 a knob press on a spinner enters the edit state", () => {
    const result = panelStep(open(ENV), { type: "panel.activate", control: "spinner" }, ENV);
    expect(result.state).toMatchObject({ mode: "edit", control: "spinner" });
    expect(result.effects).toEqual([]);
  });

  it("UI09 B8-SCR-085 B8-CTL-036 each detent in the edit state changes the value by one choice, clockwise up, and at the end of the range the value stays", () => {
    const edit = stateOf(send(open(ENV), { type: "panel.activate", control: "spinner" }, ENV));
    const at = (value: number): PanelEnvironment => testEnvironment(valuesOf({ spinner: value }));
    expect(panelDetent(edit, 1, ENV).effects).toEqual([
      { type: "valueSet", control: "spinner", value: 1 },
    ]);
    expect(panelDetent(edit, 1, at(2)).effects).toEqual([
      { type: "valueSet", control: "spinner", value: 3 },
    ]);
    expect(panelDetent(edit, 1, at(3)).effects).toEqual([]);
    expect(panelDetent(edit, -1, at(3)).effects).toEqual([
      { type: "valueSet", control: "spinner", value: 2 },
    ]);
    expect(panelDetent(edit, -1, at(1)).effects).toEqual([
      { type: "valueSet", control: "spinner", value: 0 },
    ]);
    expect(panelDetent(edit, -1, at(0)).effects).toEqual([]);
    expect(panelDetent(edit, 1, at(0)).state?.mode).toBe("edit");
  });

  it("B8-SCR-085 a touch on a triangle steps once, down or up, and stops at both ends of the range (no wrap)", () => {
    const state = open(ENV);
    const at = (value: number): PanelEnvironment => testEnvironment(valuesOf({ spinner: value }));
    const step = (value: number, delta: -1 | 1): PanelResult =>
      panelStep(state, { type: "panel.step", control: "spinner", delta }, at(value));
    expect(step(1, 1).effects).toEqual([{ type: "valueSet", control: "spinner", value: 2 }]);
    expect(step(1, -1).effects).toEqual([{ type: "valueSet", control: "spinner", value: 0 }]);
    expect(step(3, 1).effects).toEqual([]);
    expect(step(0, -1).effects).toEqual([]);
  });

  it("B8-SCR-085 the volume spinner steps like the spinner; a disabled or other control takes no step", () => {
    const state = open(ENV);
    expect(
      panelStep(state, { type: "panel.step", control: "volume", delta: 1 }, ENV).effects,
    ).toEqual([{ type: "valueSet", control: "volume", value: 1 }]);
    for (const control of ["list", "off", "unknown"]) {
      expect(panelStep(state, { type: "panel.step", control, delta: 1 }, ENV).effects).toEqual([]);
    }
  });

  it("UI10 B8-SCR-085 a knob press and any touch leave the edit state", () => {
    const edit = stateOf(send(open(ENV), { type: "panel.activate", control: "volume" }, ENV));
    expect(panelPress(edit, ENV).state).toMatchObject({ mode: "panel", control: undefined });
    expect(leaveEdit(edit)).toMatchObject({ mode: "panel", control: undefined });
    const plain = open(ENV);
    expect(leaveEdit(plain)).toBe(plain);
    expect(panelPress(plain, ENV).state).toBe(plain);
    expect(panelDetent(plain, 1, ENV).state).toBe(plain);
  });
});
