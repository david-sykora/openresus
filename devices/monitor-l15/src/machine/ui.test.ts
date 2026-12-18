import { describe, expect, it } from "vitest";

import { aedTrainingProfile } from "../setup-profiles.js";
import {
  messageKeys,
  powerOn,
  profileWith,
  send,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { OUTLINE_ORDER } from "./outline.js";

import type { MenuId } from "../menus/index.js";
import type { OutlineArea } from "./context.js";
import type { Harness } from "./harness.test-support.js";

function startOn(profileOptions = {}): Harness {
  const harness = startMachine({ setup: profileWith(profileOptions) });
  powerOn(harness);
  return harness;
}

function turn(harness: Harness, delta: -1 | 1, times = 1): void {
  for (let step = 0; step < times; step += 1) {
    send(harness, { type: "dial.rotate", delta });
  }
}

function outlineOn(harness: Harness, area: OutlineArea): void {
  const detents = OUTLINE_ORDER.indexOf(area) + 1;
  turn(harness, 1, detents);
}

function menuId(harness: Harness): MenuId | undefined {
  return snapshotOf(harness).context.menu?.id;
}

function highlighted(harness: Harness): string | undefined {
  const { menu } = snapshotOf(harness).context;
  const level = menu?.kind === "defined" ? menu.state.levels.at(-1) : undefined;
  return level === undefined ? undefined : level.menu.items.at(level.highlighted)?.id;
}

describe("outline navigation", () => {
  it("L15-SCR-050 UI01 L15-CTL-053 draws the outline on channel 1 with the first detent in either direction", () => {
    const clockwise = startOn();
    turn(clockwise, 1);
    expect(snapshotOf(clockwise).context.outline).toBe("channel1");
    expect(snapshotOf(clockwise).matches({ on: { ui: { home: "outlined" } } })).toBe(true);
    const counter = startOn();
    turn(counter, -1);
    expect(snapshotOf(counter).context.outline).toBe("channel1");
  });

  it("L15-SCR-050 UI02 L15-CTL-053 moves one area per detent in the order of the areas", () => {
    const harness = startOn();
    const order: readonly OutlineArea[] = [
      "channel1",
      "channel2",
      "channel3",
      "hr",
      "spo2",
      "co2",
      "p1",
      "p2",
      "nibp",
      "time",
      "battery",
      "wireless",
    ];
    for (const area of order) {
      turn(harness, 1);
      expect(snapshotOf(harness).context.outline).toBe(area);
    }
  });

  it("L15-CTL-053 UI02 reaches channel 2 from channel 1 with one detent and channel 3 with the next", () => {
    const harness = startOn();
    turn(harness, 1);
    turn(harness, 1);
    expect(snapshotOf(harness).context.outline).toBe("channel2");
    turn(harness, 1);
    expect(snapshotOf(harness).context.outline).toBe("channel3");
    turn(harness, -1);
    expect(snapshotOf(harness).context.outline).toBe("channel2");
  });

  it("L15-SCR-050 UI02 OQ-188 stops at the first and the last area", () => {
    const harness = startOn();
    turn(harness, 1);
    turn(harness, -1, 3);
    expect(snapshotOf(harness).context.outline).toBe("channel1");
    turn(harness, 1, 40);
    expect(snapshotOf(harness).context.outline).toBe("wireless");
  });

  it("L15-SCR-053 UI06 removes the outline with HOME SCREEN", () => {
    const harness = startOn();
    turn(harness, 1, 4);
    send(harness, { type: "press.home" });
    expect(snapshotOf(harness).context.outline).toBeUndefined();
    expect(snapshotOf(harness).matches({ on: { ui: { home: "noOutline" } } })).toBe(true);
    turn(harness, -1);
    expect(snapshotOf(harness).context.outline).toBe("channel1");
  });

  it("L15-SCR-050 UI03 opens the menu of the outlined area on a press", () => {
    const expected: readonly (readonly [OutlineArea, MenuId])[] = [
      ["channel2", "channel"],
      ["channel3", "channel"],
      ["hr", "hr"],
      ["spo2", "spo2"],
      ["co2", "co2"],
      ["nibp", "nibp"],
    ];
    for (const [area, menu] of expected) {
      const harness = startOn();
      outlineOn(harness, area);
      send(harness, { type: "dial.press" });
      expect(menuId(harness), area).toBe(menu);
      expect(snapshotOf(harness).matches({ on: { ui: "menu" } })).toBe(true);
    }
  });

  it("L15-SCR-050 UI05 does nothing on a press on channel 1, the time or the battery", () => {
    for (const area of ["channel1", "time", "battery"] as const) {
      const harness = startOn();
      outlineOn(harness, area);
      send(harness, { type: "dial.press" });
      expect(menuId(harness), area).toBeUndefined();
      expect(snapshotOf(harness).context.outline).toBe(area);
    }
  });

  it("L15-SCR-050 UI04 opens the Not Implemented panel on a press on P1, P2 or the wireless tile", () => {
    for (const area of ["p1", "p2", "wireless"] as const) {
      const harness = startOn();
      outlineOn(harness, area);
      send(harness, { type: "dial.press" });
      expect(snapshotOf(harness).context.menu, area).toEqual({
        kind: "placeholder",
        id: "notImplemented",
      });
      expect(snapshotOf(harness).matches({ on: { ui: "menu" } }), area).toBe(true);
    }
  });

  it("L15-SCR-050 UI03 ignores a press on the home screen without an outline", () => {
    const harness = startOn();
    send(harness, { type: "dial.press" });
    expect(menuId(harness)).toBeUndefined();
    expect(snapshotOf(harness).context.outline).toBeUndefined();
  });
});

describe("opening menus", () => {
  it("L15-CTL-032 UI07 opens the Options menu on Patient with OPTIONS", () => {
    const harness = startOn();
    send(harness, { type: "press.options" });
    expect(menuId(harness)).toBe("options");
    expect(highlighted(harness)).toBe("patient");
  });

  it("L15-CTL-032 UI07 opens the Options menu from an outlined home screen", () => {
    const harness = startOn();
    turn(harness, 1, 4);
    send(harness, { type: "press.options" });
    expect(menuId(harness)).toBe("options");
  });

  it("L15-CTL-032 UI08 ignores OPTIONS in the AED protocol", () => {
    const harness = startMachine({ setup: aedTrainingProfile });
    powerOn(harness);
    expect(snapshotOf(harness).context.mode).toBe("aed");
    send(harness, { type: "press.options" });
    expect(menuId(harness)).toBeUndefined();
  });

  it("L15-CTL-032 UI08 ignores OPTIONS in the AED protocol while a menu is open", () => {
    const harness = startMachine({ setup: aedTrainingProfile });
    powerOn(harness);
    send(harness, { type: "ui.open", id: "events" });
    send(harness, { type: "press.options" });
    expect(menuId(harness)).toBe("events");
  });

  it("L15-SCR-051 UI09 opens a menu that a region asks for and replaces one that is open", () => {
    const harness = startOn();
    send(harness, { type: "ui.open", id: "transmit" });
    expect(menuId(harness)).toBe("transmit");
    send(harness, { type: "ui.open", id: "events" });
    expect(menuId(harness)).toBe("events");
    send(harness, { type: "press.options" });
    expect(menuId(harness)).toBe("options");
  });

  it("L15-SCR-050 UI04 UI44 keeps the Not Implemented panel of an area of a feature that is not in 1.0 on dial input", () => {
    const harness = startOn();
    outlineOn(harness, "wireless");
    send(harness, { type: "dial.press" });
    turn(harness, 1);
    send(harness, { type: "dial.press" });
    expect(snapshotOf(harness).context.menu).toEqual({
      kind: "placeholder",
      id: "notImplemented",
    });
  });
});

describe("the Options menu", () => {
  it("L15-CTL-053 UI10 moves the highlight with the dial and stops at the ends", () => {
    const harness = startOn();
    send(harness, { type: "press.options" });
    const rows: (string | undefined)[] = [highlighted(harness)];
    for (let step = 0; step < 7; step += 1) {
      turn(harness, 1);
      rows.push(highlighted(harness));
    }
    expect(rows).toEqual([
      "patient",
      "pacing",
      "dateTime",
      "alarmVolume",
      "archives",
      "print",
      "userTest",
      "userTest",
    ]);
    turn(harness, -1, 20);
    expect(highlighted(harness)).toBe("patient");
  });

  it("L15-CTL-053 UI10 keeps the outline away while a menu is open (the menu consumes the dial)", () => {
    const harness = startOn();
    send(harness, { type: "press.options" });
    turn(harness, 1, 2);
    expect(snapshotOf(harness).context.outline).toBeUndefined();
  });

  it("L15-SCR-051 UI27 to UI32 opens the Not Implemented panel for each pressed row", () => {
    for (let detents = 0; detents < 6; detents += 1) {
      const harness = startOn();
      send(harness, { type: "press.options" });
      turn(harness, 1, detents);
      send(harness, { type: "dial.press" });
      expect(menuId(harness), String(detents)).toBe("notImplemented");
    }
  });

  it("L15-PWR-041 UI33 OQ-122 closes the menu on User Test and does nothing else", () => {
    const harness = startOn();
    harness.clock.advanceBy(3000);
    harness.tones.length = 0;
    harness.actions.length = 0;
    send(harness, { type: "press.options" });
    turn(harness, 1, 6);
    expect(highlighted(harness)).toBe("userTest");
    send(harness, { type: "dial.press" });
    expect(menuId(harness)).toBeUndefined();
    expect(snapshotOf(harness).matches({ on: { ui: { home: "noOutline" } } })).toBe(true);
    expect(messageKeys(harness)).toEqual([]);
    expect(harness.tones).toEqual([]);
    expect(harness.actions).toEqual([]);
    expect(snapshotOf(harness).matches("on")).toBe(true);
  });
});

describe("closing menus", () => {
  it("L15-SCR-053 UI13 closes any menu and any submenu with HOME SCREEN", () => {
    const ids: readonly MenuId[] = ["options", "notImplemented", "hr", "events", "transmit"];
    for (const id of ids) {
      const harness = startOn();
      send(harness, { type: "ui.open", id });
      send(harness, { type: "press.home" });
      expect(menuId(harness), id).toBeUndefined();
      expect(snapshotOf(harness).matches({ on: { ui: { home: "noOutline" } } })).toBe(true);
    }
  });

  it("L15-SCR-053 UI13 closes a menu that was opened from an outlined area and clears the outline", () => {
    const harness = startOn();
    outlineOn(harness, "hr");
    send(harness, { type: "dial.press" });
    send(harness, { type: "press.home" });
    expect(snapshotOf(harness).context.outline).toBeUndefined();
  });

  it("L15-SCR-053 closes the menu when a region asks for it (menu.close)", () => {
    const harness = startOn();
    send(harness, { type: "press.options" });
    send(harness, { type: "menu.close" });
    expect(menuId(harness)).toBeUndefined();
  });

  it("L15-SCR-052 UI10 closes a menu after the setup timeout with no input (5, 10 and 30 s)", () => {
    for (const seconds of [5, 10, 30] as const) {
      const harness = startOn({ menuTimeoutS: seconds });
      send(harness, { type: "press.options" });
      harness.clock.advanceBy(seconds * 1000 - 1);
      expect(menuId(harness), `${String(seconds)} s`).toBe("options");
      harness.clock.advanceBy(1);
      expect(menuId(harness), `${String(seconds)} s`).toBeUndefined();
      expect(snapshotOf(harness).matches({ on: { ui: { home: "noOutline" } } })).toBe(true);
    }
  });

  it("L15-SCR-052 UI10 restarts the menu timeout with every input", () => {
    const harness = startOn({ menuTimeoutS: 5 });
    send(harness, { type: "press.options" });
    harness.clock.advanceBy(4999);
    turn(harness, 1);
    harness.clock.advanceBy(4999);
    expect(menuId(harness)).toBe("options");
    send(harness, { type: "dial.rotate", delta: -1 });
    harness.clock.advanceBy(4999);
    expect(menuId(harness)).toBe("options");
    harness.clock.advanceBy(1);
    expect(menuId(harness)).toBeUndefined();
  });

  it("L15-SCR-052 UI28 L15-OPT-008 uses the setup timeout for the panel of the Pacing row, not 30 s", () => {
    const harness = startOn({ menuTimeoutS: 5 });
    send(harness, { type: "press.options" });
    turn(harness, 1);
    send(harness, { type: "dial.press" });
    expect(menuId(harness)).toBe("notImplemented");
    harness.clock.advanceBy(4999);
    expect(menuId(harness)).toBe("notImplemented");
    harness.clock.advanceBy(1);
    expect(menuId(harness)).toBeUndefined();
  });

  it("L15-SCR-052 UI09 uses 30 s for the transmit and 12-lead menus whatever the setup says", () => {
    for (const id of ["transmit", "twelveLeadAge", "twelveLeadSex"] as const) {
      const harness = startOn({ menuTimeoutS: 5 });
      send(harness, { type: "ui.open", id });
      harness.clock.advanceBy(29_999);
      expect(menuId(harness), id).toBe(id);
      harness.clock.advanceBy(1);
      expect(menuId(harness), id).toBeUndefined();
    }
  });

  it("L15-SCR-052 UI09 uses the setup timeout for the other menus that regions open", () => {
    const harness = startOn({ menuTimeoutS: 10 });
    send(harness, { type: "ui.open", id: "events" });
    harness.clock.advanceBy(9999);
    expect(menuId(harness)).toBe("events");
    harness.clock.advanceBy(1);
    expect(menuId(harness)).toBeUndefined();
  });

  it("L15-SCR-052 UI07 starts the timeout again when OPTIONS replaces an open menu", () => {
    const harness = startOn({ menuTimeoutS: 5 });
    send(harness, { type: "ui.open", id: "events" });
    harness.clock.advanceBy(4000);
    send(harness, { type: "press.options" });
    harness.clock.advanceBy(4999);
    expect(menuId(harness)).toBe("options");
    harness.clock.advanceBy(1);
    expect(menuId(harness)).toBeUndefined();
  });
});
