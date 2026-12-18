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

function highlighted(harness: Harness): string | undefined {
  return snapshotOf(harness).context.ui.highlight;
}

function started(key: "on" | "aed" | "manual" = "on"): Harness {
  const harness = startMachine({ hooks: TEST_HOOKS });
  powerOn(harness, key);
  return harness;
}

describe("the field highlight in monitoring mode", () => {
  it("C3-SCR-046 C3-CTL-035 UI01 the first detent in either direction highlights curve field 1", () => {
    for (const delta of [1, -1] as const) {
      const harness = started();
      expect(highlighted(harness)).toBeUndefined();
      rotate(harness, delta);
      expect(highlighted(harness)).toBe("curve1");
      expect(inState(harness, { on: { ui: { menu: "highlight" } } })).toBe(true);
    }
  });

  it("C3-SCR-046 UI02 walks curve fields 1-4, then parameter fields 1-5, then curve field 1 again", () => {
    const harness = started();
    const seen: (string | undefined)[] = [];
    for (let detent = 0; detent < 10; detent += 1) {
      rotate(harness, 1);
      seen.push(highlighted(harness));
    }
    expect(seen).toEqual([
      "curve1",
      "curve2",
      "curve3",
      "curve4",
      "parameter1",
      "parameter2",
      "parameter3",
      "parameter4",
      "parameter5",
      "curve1",
    ]);
  });

  it("C3-SCR-046 C3-CTL-039 UI02 counter-clockwise goes the reverse way, wrapping from curve field 1 to parameter field 5", () => {
    const harness = started();
    rotate(harness, -1);
    expect(highlighted(harness)).toBe("curve1");
    rotate(harness, -1);
    expect(highlighted(harness)).toBe("parameter5");
    rotate(harness, -1);
    expect(highlighted(harness)).toBe("parameter4");
  });

  it("C3-CTL-041 processes every detent without acceleration", () => {
    const harness = started();
    rotate(harness, 1, 7);
    expect(highlighted(harness)).toBe("parameter3");
  });

  it("C3-SCR-047 names the highlighted field for the view and no other menu", () => {
    const harness = started();
    rotate(harness, 1, 2);
    expect(menuModelOf(snapshotOf(harness))).toEqual({ kind: "highlight", field: "curve2" });
  });

  it("C3-SCR-048 UI03 removes the highlight 10 s after the last jog input, each detent restarts the time (OQ-507)", () => {
    const harness = started();
    rotate(harness, 1);
    harness.clock.advanceBy(9999);
    expect(highlighted(harness)).toBe("curve1");
    rotate(harness, 1);
    harness.clock.advanceBy(9999);
    expect(highlighted(harness)).toBe("curve2");
    harness.clock.advanceBy(1);
    expect(highlighted(harness)).toBeUndefined();
    expect(inState(harness, { on: { ui: { menu: "idle" } } })).toBe(true);
    expect(menuModelOf(snapshotOf(harness))).toBeUndefined();
  });

  it("C3-SCR-072 keeps no timer on the clock for a highlight that was removed", () => {
    const harness = started();
    harness.clock.advanceBy(2000);
    const timersBefore = harness.clock.pendingTimerCount();
    rotate(harness, 1);
    expect(harness.clock.pendingTimerCount()).toBe(timersBefore + 1);
    harness.clock.advanceBy(10_000);
    expect(harness.clock.pendingTimerCount()).toBe(timersBefore);
  });

  it("C3-SCR-048 UI04 UI23 UI32 Back, a short press of Home and a short press of Monitor remove the highlight", () => {
    for (const key of ["back", "home", "monitor"] as const) {
      const harness = started();
      rotate(harness, 1);
      click(harness, key);
      expect(highlighted(harness)).toBeUndefined();
    }
  });

  it("C3-SCR-048 UI30 UI31 a softkey with a label and a mode key remove the highlight", () => {
    const withSoftkey = started();
    rotate(withSoftkey, 1);
    click(withSoftkey, "soft3");
    expect(highlighted(withSoftkey)).toBeUndefined();
    const withMode = started();
    rotate(withMode, 1);
    click(withMode, "aed");
    expect(highlighted(withMode)).toBeUndefined();
    expect(inState(withMode, { on: { mode: "aed" } })).toBe(true);
  });

  it("C3-SCR-048 C3-CTL-032 keeps the highlight under a blank softkey and under keys without a function", () => {
    const harness = started();
    rotate(harness, 1);
    click(harness, "soft7");
    click(harness, "shock");
    click(harness, "event");
    expect(highlighted(harness)).toBe("curve1");
    click(harness, "analyse");
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
    expect(highlighted(harness)).toBeUndefined();
  });

  it("C3-SCR-048 UI41 a mode change removes the highlight", () => {
    const harness = started();
    rotate(harness, 1);
    click(harness, "pacer");
    expect(highlighted(harness)).toBeUndefined();
  });
});

describe("the field highlight in AED, manual and pacer mode", () => {
  it.each(["aed", "manual"] as const)(
    "C3-SCR-100 C3-CTL-038 UI01 UI02 walks curve fields 1-2, then parameter fields 1-5 in %s mode",
    (key) => {
      const harness = started(key);
      if (key === "manual") {
        dialPress(harness);
      }
      const seen: (string | undefined)[] = [];
      for (let detent = 0; detent < 8; detent += 1) {
        rotate(harness, 1);
        seen.push(highlighted(harness));
      }
      expect(seen).toEqual([
        "curve1",
        "curve2",
        "parameter1",
        "parameter2",
        "parameter3",
        "parameter4",
        "parameter5",
        "curve1",
      ]);
    },
  );

  it("C3-SCR-100 walks the same fields in pacer mode and counter-clockwise from curve field 1 to parameter field 5", () => {
    const harness = started();
    click(harness, "pacer");
    click(harness, "soft4");
    rotate(harness, -1);
    expect(highlighted(harness)).toBe("curve1");
    rotate(harness, -1);
    expect(highlighted(harness)).toBe("parameter5");
  });

  it("C3-SCR-100 never highlights the panel: the highlight order has no panel field", () => {
    const harness = started("aed");
    const seen = new Set<string | undefined>();
    for (let detent = 0; detent < 20; detent += 1) {
      rotate(harness, 1);
      seen.add(highlighted(harness));
    }
    expect([...seen].sort()).toEqual([
      "curve1",
      "curve2",
      "parameter1",
      "parameter2",
      "parameter3",
      "parameter4",
      "parameter5",
    ]);
  });

  it("C3-CTL-038 UI06 a press with no field highlighted does nothing in a therapy mode: the main menu opens only in monitoring mode", () => {
    for (const key of ["aed", "manual"] as const) {
      const harness = started(key);
      if (key === "manual") {
        dialPress(harness);
      }
      dialPress(harness);
      expect(inState(harness, { on: { ui: { menu: "idle" } } })).toBe(true);
    }
  });

  it("C3-CTL-038 leaves the highlight to the owner of a value: no detent highlights while the jog dial is assigned", () => {
    const assigned = monitorC3Machine.provide({ guards: { jogAssignedToValue: () => true } });
    const harness = startMachine({ hooks: TEST_HOOKS, machine: assigned });
    powerOn(harness, "aed");
    rotate(harness, 1);
    dialPress(harness);
    expect(highlighted(harness)).toBeUndefined();
    expect(inState(harness, { on: { ui: { menu: "idle" } } })).toBe(true);
  });
});
