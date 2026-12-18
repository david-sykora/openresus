import { describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  inState,
  powerOn,
  rotate,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { TEST_HOOKS } from "./hooks.test-support.js";
import { menuModelOf } from "./selectors/menu-model.js";

import type { SoftkeyLabel } from "../menus/softkey-label.js";
import type { Harness } from "./harness.test-support.js";

/** Starts in monitoring mode and highlights curve field `n` (1 to 4). */
function withHighlight(curve: 1 | 2 | 3 | 4, key: "on" | "aed" = "on"): Harness {
  const harness = startMachine({ hooks: TEST_HOOKS });
  powerOn(harness, key);
  rotate(harness, 1, curve);
  return harness;
}

/** Opens the context menu of the highlighted field and moves to row `row`. */
function openAtRow(harness: Harness, row: number): void {
  dialPress(harness);
  rotate(harness, 1, row);
}

function menu(harness: Harness): ReturnType<typeof menuModelOf> {
  return menuModelOf(snapshotOf(harness));
}

function seen(harness: Harness, type: string): number {
  return harness.events.filter((event) => event === type).length;
}

describe("opening a context menu", () => {
  it("C3-SCR-049 C3-CTL-036 UI07 a jog press on a highlighted field opens its menu over the field with the first row highlighted", () => {
    const harness = withHighlight(2);
    dialPress(harness);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    expect(menu(harness)).toMatchObject({ kind: "context", field: "curve2", highlightedRow: 0 });
  });

  it("C3-SCR-049 offers the rows of the field only: a field without a menu stays highlighted and nothing opens", () => {
    const harness = withHighlight(3);
    dialPress(harness);
    expect(inState(harness, { on: { ui: { menu: "highlight" } } })).toBe(true);
    expect(menu(harness)).toEqual({ kind: "highlight", field: "curve3" });
  });

  it("C3-SCR-049 C3-SCR-047 a field with no area hooks has no menu: with the default hooks a jog press opens nothing", () => {
    const harness = startMachine();
    powerOn(harness);
    rotate(harness, 1);
    dialPress(harness);
    expect(menu(harness)).toEqual({ kind: "highlight", field: "curve1" });
  });

  it("C3-SCR-048 UI07 keeps the field highlighted while its menu is open: the 10 s highlight timer does not run", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    harness.clock.advanceBy(20_000);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
  });

  it("C3-CTL-038 C3-SCR-100 opens the context menu of a highlighted field in AED mode too", () => {
    const harness = withHighlight(2, "aed");
    dialPress(harness);
    expect(menu(harness)).toMatchObject({ kind: "context", field: "curve2" });
  });
});

describe("what the view draws", () => {
  it("C3-SCR-053 names the highlighted field the menu opens over, so the view can place it at the field", () => {
    for (const curve of [1, 2, 4] as const) {
      const harness = withHighlight(curve);
      dialPress(harness);
      expect(menu(harness)).toMatchObject({ kind: "context", field: `curve${String(curve)}` });
    }
  });

  it("C3-SCR-055 marks the highlighted row, the row in edit and the greyed rows for the view to colour", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    expect(menu(harness)).toMatchObject({ highlightedRow: 2, candidate: 1 });
    const model = menu(harness);
    expect(
      model?.kind === "context" ? model.rows.filter((row) => row.greyed === true) : [],
    ).toHaveLength(1);
  });

  it("C3-SCR-050 C3-SCR-053 gives the view the field and the number of rows, from which it sizes and places the menu", () => {
    const harness = withHighlight(2);
    dialPress(harness);
    const model = menu(harness);
    expect(model).toMatchObject({ kind: "context", field: "curve2" });
    expect(model?.kind === "context" ? model.rows : []).toHaveLength(5);
  });

  it("C3-SCR-052 C3-SCR-055 carries the ids and the states of the rows, not their texts or colours: the texts are the areas', the look is the view's", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    const model = menu(harness);
    expect(model?.kind === "context" ? model.rows.map((row) => row.id) : []).toEqual([
      "title",
      "lead",
      "speed",
      "filter",
      "alarm",
    ]);
    expect(model).toMatchObject({ highlightedRow: 2, candidate: 1 });
  });
});

describe("moving through the rows", () => {
  it("C3-SCR-054 C3-CTL-037 UI08 a detent moves the row highlight and stops at the first and the last row", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    rotate(harness, -1);
    expect(menu(harness)).toMatchObject({ highlightedRow: 0 });
    rotate(harness, 1, 2);
    expect(menu(harness)).toMatchObject({ highlightedRow: 2 });
    rotate(harness, 1, 10);
    expect(menu(harness)).toMatchObject({ highlightedRow: 4 });
  });

  it("C3-SCR-101 MO09 AL04 lets the highlight rest on a greyed row, where a press has no effect: no notice, no tone, the menu stays", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 4);
    const before = snapshotOf(harness).context.ui.menu;
    harness.events.length = 0;
    harness.effects.length = 0;
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBe(before);
    expect(seen(harness, "notice.show")).toBe(0);
    expect(seen(harness, "menu.action")).toBe(0);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    expect(harness.effects).toEqual([]);
  });

  it("C3-SCR-051 exposes greyed rows and the row kinds to the view without deciding their look", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    const model = menu(harness);
    expect(model?.kind === "context" ? model.rows.map((row) => row.greyed ?? false) : []).toEqual([
      false,
      false,
      false,
      false,
      true,
    ]);
  });
});

describe("pressing a row", () => {
  it("C3-SCR-051 MO08 a notice row asks for the Not Implemented notice and the menu stays open", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    harness.events.length = 0;
    harness.clock.advanceBy(29_000);
    dialPress(harness);
    expect(seen(harness, "notice.show")).toBeGreaterThan(0);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    harness.clock.advanceBy(29_999);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
  });

  it("C3-SCR-054 UI10 an action row acts, closes the menu and leaves the field highlighted", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 3);
    harness.events.length = 0;
    dialPress(harness);
    expect(seen(harness, "menu.action")).toBeGreaterThan(0);
    expect(menu(harness)).toEqual({ kind: "highlight", field: "curve1" });
    harness.clock.advanceBy(9999);
    expect(menu(harness)).toEqual({ kind: "highlight", field: "curve1" });
    harness.clock.advanceBy(1);
    expect(menu(harness)).toBeUndefined();
  });

  it("C3-SCR-051 MO10 UI09 a press on a value row starts editing it, from the value it shows", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    expect(inState(harness, { on: { ui: { menu: "contextEdit" } } })).toBe(true);
    expect(menu(harness)).toMatchObject({ kind: "context", highlightedRow: 2, candidate: 1 });
  });

  it("C3-SCR-051 MO11 UI11 a detent shows the next or previous value and stops at the ends (OQ-598)", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    rotate(harness, 1);
    expect(menu(harness)).toMatchObject({ candidate: 2 });
    rotate(harness, 1, 5);
    expect(menu(harness)).toMatchObject({ candidate: 2 });
    rotate(harness, -1, 5);
    expect(menu(harness)).toMatchObject({ candidate: 0 });
  });

  it("C3-SCR-054 UI13 confirming a value row applies it and leaves the menu open", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    rotate(harness, 1);
    harness.events.length = 0;
    dialPress(harness);
    expect(seen(harness, "menu.select")).toBeGreaterThan(0);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    const model = menu(harness);
    expect(model?.kind === "context" ? model.rows[2]?.valueIndex : undefined).toBe(2);
    expect(model).toMatchObject({ candidate: undefined });
  });

  it("C3-SCR-054 MO12 UI12 confirming a closing row (lead, gain, sweep speed) applies it, closes the menu and leaves the field highlighted", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 1);
    dialPress(harness);
    rotate(harness, 1);
    harness.events.length = 0;
    dialPress(harness);
    expect(seen(harness, "menu.select")).toBeGreaterThan(0);
    expect(menu(harness)).toEqual({ kind: "highlight", field: "curve1" });
  });

  it("C3-SCR-051 UI14 MO14 Back leaves editing and the value stays as before the edit", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    rotate(harness, 1);
    click(harness, "back");
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    const model = menu(harness);
    expect(model).toMatchObject({ candidate: undefined, highlightedRow: 2 });
    expect(model?.kind === "context" ? model.rows[2]?.valueIndex : undefined).toBe(1);
  });
});

describe("timeouts and one menu at a time", () => {
  it("C3-CTL-032 MO06 a softkey with a greyed label opens no softkey menu and changes no labels", () => {
    const greyed: SoftkeyLabel = {
      kind: "text",
      textKey: "device.monitorC3.softkey.ok",
      greyed: true,
    };
    const harness = startMachine({
      hooks: {
        ...TEST_HOOKS,
        modeSoftkeys: () => [greyed, greyed, greyed, greyed, greyed, greyed, greyed],
      },
    });
    powerOn(harness);
    click(harness, "soft1");
    expect(menu(harness)).toBeUndefined();
    rotate(harness, 1);
    dialPress(harness);
    click(harness, "soft6");
    expect(menu(harness)).toMatchObject({ kind: "context" });
  });

  it("C3-CTL-032 MO06 a softkey with a greyed label has no function: it closes no menu and no highlight", () => {
    const greyed: SoftkeyLabel = {
      kind: "text",
      textKey: "device.monitorC3.softkey.ok",
      greyed: true,
    };
    const harness = startMachine({
      hooks: {
        ...TEST_HOOKS,
        modeSoftkeys: () => [greyed, greyed, greyed, greyed, greyed, greyed, greyed],
      },
    });
    powerOn(harness);
    rotate(harness, 1);
    click(harness, "soft3");
    expect(menu(harness)).toEqual({ kind: "highlight", field: "curve1" });
    dialPress(harness);
    click(harness, "soft3");
    expect(menu(harness)).toMatchObject({ kind: "context" });
  });

  it("C3-SCR-072 UI22 closes 30 s after the last input, discarding an unconfirmed value and removing the highlight", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    rotate(harness, 1);
    harness.clock.advanceBy(29_999);
    expect(inState(harness, { on: { ui: { menu: "contextEdit" } } })).toBe(true);
    harness.clock.advanceBy(1);
    expect(inState(harness, { on: { ui: { menu: "idle" } } })).toBe(true);
    expect(snapshotOf(harness).context.ui).toMatchObject({
      highlight: undefined,
      menu: undefined,
    });
  });

  it("C3-SCR-072 UI08 every detent restarts the 30 s", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    harness.clock.advanceBy(29_000);
    rotate(harness, 1);
    harness.clock.advanceBy(29_999);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
    harness.clock.advanceBy(1);
    expect(inState(harness, { on: { ui: { menu: "idle" } } })).toBe(true);
  });

  it("C3-SCR-073 UI42 an area can close the menu and leave the field highlighted", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    harness.actor.send({ type: "ui.menu.close" });
    expect(menu(harness)).toEqual({ kind: "highlight", field: "curve1" });
  });

  it("C3-SCR-073 UI30 a softkey with a label closes the menu, discards the value and removes the highlight, then acts", () => {
    const harness = withHighlight(1);
    openAtRow(harness, 2);
    dialPress(harness);
    rotate(harness, 1);
    click(harness, "soft3");
    expect(menu(harness)).toBeUndefined();
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-SCR-073 UI30 a blank softkey has no effect on an open menu", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    click(harness, "soft7");
    expect(menu(harness)).toMatchObject({ kind: "context" });
  });

  it("C3-SCR-073 UI24 a softkey that opens a softkey menu closes the context menu and opens its own: one menu at a time", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    click(harness, "soft1");
    expect(menu(harness)).toMatchObject({ kind: "softkey", menuId: "qrs" });
    expect(snapshotOf(harness).context.ui).toMatchObject({ menu: undefined, highlight: undefined });
  });

  it("C3-SCR-073 UI31 a mode key and On/Off close the menu first, then act", () => {
    const withMode = withHighlight(1);
    dialPress(withMode);
    click(withMode, "manual");
    expect(menu(withMode)).toBeUndefined();
    expect(inState(withMode, { on: { mode: "manual" } })).toBe(true);
    const withOnOff = withHighlight(1);
    dialPress(withOnOff);
    click(withOnOff, "on");
    expect(menu(withOnOff)).toBeUndefined();
    expect(inState(withOnOff, { on: { prompt: { offPrompt: "normal" } } })).toBe(true);
  });

  it("C3-SCR-073 C3-CTL-032 a key without a function in the state leaves the menu open", () => {
    const harness = withHighlight(1);
    dialPress(harness);
    click(harness, "shock");
    click(harness, "browser");
    expect(menu(harness)).toMatchObject({ kind: "context" });
  });
});
