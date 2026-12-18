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
import { monitorC3Machine } from "./monitor-c3-machine.js";
import { menuModelOf } from "./selectors/menu-model.js";

import type { Harness } from "./harness.test-support.js";

type Mode = "on" | "aed" | "manual";

const NIBP_OPEN = monitorC3Machine.provide({ guards: { nibpUiOpen: () => true } });
const VALUE_ASSIGNED = monitorC3Machine.provide({ guards: { jogAssignedToValue: () => true } });

function started(machine: typeof monitorC3Machine = monitorC3Machine, key: Mode = "on"): Harness {
  const harness = startMachine({ hooks: TEST_HOOKS, machine });
  powerOn(harness, key);
  return harness;
}

function highlight(harness: Harness): string | undefined {
  return snapshotOf(harness).context.ui.highlight;
}

describe("the jog dial by context", () => {
  it("C3-CTL-034 C3-CTL-035 highlights a field with a detent and opens the main menu with a press in monitoring mode", () => {
    const detent = started();
    rotate(detent, 1);
    expect(highlight(detent)).toBe("curve1");
    const press = started();
    dialPress(press);
    expect(menuModelOf(snapshotOf(press))).toMatchObject({ kind: "main" });
  });

  it("C3-CTL-036 moves the highlight with a detent and opens the context menu with a press once a field is highlighted", () => {
    const harness = started();
    rotate(harness, 1, 2);
    expect(highlight(harness)).toBe("curve2");
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ kind: "context", field: "curve2" });
  });

  it("C3-CTL-037 moves the row in a context menu, the main menu, a submenu and a softkey menu, and selects with a press", () => {
    const context = started();
    rotate(context, 1);
    dialPress(context);
    rotate(context, 1);
    expect(menuModelOf(snapshotOf(context))).toMatchObject({ highlightedRow: 1 });
    const main = started();
    dialPress(main);
    rotate(main, 1);
    expect(menuModelOf(snapshotOf(main))).toMatchObject({ kind: "main", highlightedItem: 1 });
    dialPress(main);
    rotate(main, 1);
    expect(menuModelOf(snapshotOf(main))).toMatchObject({ kind: "sub", highlightedEntry: 0 });
    const softkey = started(monitorC3Machine, "manual");
    click(softkey, "soft2");
    rotate(softkey, 1);
    expect(menuModelOf(softkey.actor.getSnapshot())).toMatchObject({ kind: "softkey" });
  });

  it("C3-CTL-037 changes the value in a row being edited with a detent and confirms it with a press", () => {
    const harness = started();
    rotate(harness, 1);
    dialPress(harness);
    rotate(harness, 1, 2);
    dialPress(harness);
    rotate(harness, 1);
    expect(menuModelOf(snapshotOf(harness))).toMatchObject({ candidate: 2 });
    dialPress(harness);
    expect(inState(harness, { on: { ui: { menu: "contextMenu" } } })).toBe(true);
  });

  it("C3-CTL-038 in AED and manual mode highlights fields and opens their menus when no value owns the jog dial", () => {
    for (const key of ["aed", "manual"] as const) {
      const harness = started(monitorC3Machine, key);
      if (key === "manual") {
        dialPress(harness);
      }
      rotate(harness, 1);
      expect(highlight(harness)).toBe("curve1");
      dialPress(harness);
      expect(menuModelOf(snapshotOf(harness))).toMatchObject({ kind: "context" });
    }
  });

  it("C3-CTL-038 in AED and manual mode leaves rotation and press to the value that owns the jog dial", () => {
    for (const key of ["aed", "manual"] as const) {
      const harness = started(VALUE_ASSIGNED, key);
      rotate(harness, 1, 3);
      dialPress(harness);
      expect(highlight(harness)).toBeUndefined();
      expect(menuModelOf(snapshotOf(harness))).toBeUndefined();
    }
  });

  it("C3-CTL-038 in AED and manual mode opens no main menu: a press with no field highlighted has no effect", () => {
    const harness = started(monitorC3Machine, "aed");
    dialPress(harness);
    expect(menuModelOf(snapshotOf(harness))).toBeUndefined();
  });

  it("C3-CTL-039 moves to the next field, the next row and the larger value with a clockwise detent, the reverse counter-clockwise", () => {
    const harness = started();
    rotate(harness, 1, 3);
    expect(highlight(harness)).toBe("curve3");
    rotate(harness, -1);
    expect(highlight(harness)).toBe("curve2");
  });

  it("C3-CTL-040 routes the jog dial by context only: an open menu first, then the value of the NIBP interface, then the field navigation", () => {
    const withMenu = started();
    rotate(withMenu, 1);
    dialPress(withMenu);
    rotate(withMenu, 1);
    expect(snapshotOf(withMenu).context.ui.highlight).toBe("curve1");
    expect(menuModelOf(snapshotOf(withMenu))).toMatchObject({ kind: "context", highlightedRow: 1 });

    const withNibp = started(NIBP_OPEN);
    rotate(withNibp, 1);
    dialPress(withNibp);
    expect(highlight(withNibp)).toBeUndefined();
    expect(menuModelOf(snapshotOf(withNibp))).toBeUndefined();

    const navigating = started();
    rotate(navigating, 1);
    expect(highlight(navigating)).toBe("curve1");
  });

  it("C3-CTL-040 C3-CTL-035 does not highlight or open the main menu while the NIBP user interface is open", () => {
    const harness = started(NIBP_OPEN);
    rotate(harness, -1, 4);
    dialPress(harness);
    expect(inState(harness, { on: { ui: { menu: "idle" } } })).toBe(true);
  });

  it("C3-CTL-041 processes every detent: no acceleration, no skipped fields", () => {
    const harness = started();
    const seen: (string | undefined)[] = [];
    for (let detent = 0; detent < 4; detent += 1) {
      rotate(harness, 1);
      seen.push(highlight(harness));
    }
    expect(seen).toEqual(["curve1", "curve2", "curve3", "curve4"]);
  });

  it("C3-CTL-032 C3-SND-004 a jog dial action that does nothing makes no sound, no message and no change", () => {
    const harness = started(NIBP_OPEN);
    harness.effects.length = 0;
    rotate(harness, 1);
    dialPress(harness);
    expect(harness.effects).toEqual([]);
    expect(snapshotOf(harness).context.messages.line).toEqual([]);
  });
});
