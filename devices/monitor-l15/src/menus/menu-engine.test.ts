import { describe, expect, it } from "vitest";

import { highlightedItem } from "@openresus/device-sdk";

import { FIXED_MENU_TIMEOUT_MS, MENU_IDS, menuSpec, menuTimeoutMs } from "./menu-catalogue.js";
import { openMenu, stepMenu } from "./menu-engine.js";
import { OPTIONS_MENU } from "./options-menu.js";

import type { MenuId } from "./menu-catalogue.js";
import type { OpenMenu } from "./menu-engine.js";

function rowOf(menu: OpenMenu | undefined): string | undefined {
  return menu?.kind === "defined" ? highlightedItem(menu.state)?.id : undefined;
}

function turn(menu: OpenMenu | undefined, delta: number): OpenMenu | undefined {
  return menu === undefined ? undefined : stepMenu(menu, { type: "rotate", delta });
}

function press(menu: OpenMenu | undefined): OpenMenu | undefined {
  return menu === undefined ? undefined : stepMenu(menu, { type: "press" });
}

describe("menu table", () => {
  it("L15-SCR-051 gives every menu its own screen of the catalogue", () => {
    const screens = MENU_IDS.map((id) => menuSpec(id).screen);
    expect(new Set(screens).size).toBe(MENU_IDS.length);
    expect(menuSpec("options").screen).toBe("SC-082");
    expect(menuSpec("optionsPatient").screen).toBe("SC-083");
    expect(menuSpec("notImplemented").screen).toBe("SC-174");
    expect(menuSpec("lead").screen).toBe("SC-070");
  });

  it("L15-SCR-052 uses the setup timeout for ordinary menus", () => {
    expect(menuTimeoutMs("options", 5)).toBe(5000);
    expect(menuTimeoutMs("options", 10)).toBe(10_000);
    expect(menuTimeoutMs("lead", 30)).toBe(30_000);
  });

  it("L15-SCR-052 uses 30 s for the pacing, 12-lead age, 12-lead sex and transmit menus", () => {
    const fixed: readonly MenuId[] = [
      "optionsPacing",
      "twelveLeadAge",
      "twelveLeadSex",
      "transmit",
    ];
    for (const id of fixed) {
      expect(menuTimeoutMs(id, 5), id).toBe(FIXED_MENU_TIMEOUT_MS);
    }
    expect(FIXED_MENU_TIMEOUT_MS).toBe(30_000);
  });
});

describe("menu engine", () => {
  it("L15-CTL-053 opens the Options menu on its first row with the speed dial moving the highlight", () => {
    const menu = openMenu("options");
    expect(menu.kind).toBe("defined");
    expect(rowOf(menu)).toBe("patient");
    expect(rowOf(turn(menu, 1))).toBe("pacing");
    expect(rowOf(turn(turn(menu, 1), 1))).toBe("dateTime");
    expect(rowOf(turn(turn(turn(menu, 1), 1), -1))).toBe("pacing");
  });

  it("L15-CTL-053 stops the highlight at the first and the last row", () => {
    const menu = openMenu("options");
    expect(rowOf(turn(menu, -1))).toBe("patient");
    const last = OPTIONS_MENU.items.length - 1;
    expect(rowOf(turn(menu, last))).toBe("userTest");
    expect(rowOf(turn(menu, last + 5))).toBe("userTest");
  });

  it("L15-SCR-051 opens the Not Implemented placeholder on a press of each row (UI27 to UI32)", () => {
    for (let detents = 0; detents < 6; detents += 1) {
      const opened = press(turn(openMenu("options"), detents));
      expect(opened, String(detents)).toEqual({ kind: "placeholder", id: "notImplemented" });
    }
  });

  it("L15-PWR-041 closes the menu on User Test and does nothing else (UI33)", () => {
    const userTest = turn(openMenu("options"), 6);
    expect(rowOf(userTest)).toBe("userTest");
    expect(press(userTest)).toBeUndefined();
  });

  it("L15-SCR-053 closes any menu on HOME (UI13)", () => {
    expect(stepMenu(openMenu("options"), { type: "home" })).toBeUndefined();
    expect(stepMenu(openMenu("lead"), { type: "home" })).toBeUndefined();
    expect(stepMenu(openMenu("notImplemented"), { type: "home" })).toBeUndefined();
  });

  it("L15-SCR-052 closes a menu on the timeout event", () => {
    expect(stepMenu(openMenu("options"), { type: "timeout" })).toBeUndefined();
    expect(stepMenu(openMenu("channel"), { type: "timeout" })).toBeUndefined();
  });

  it("L15-SCR-050 opens an empty placeholder without rows for the menus of features that are not in 1.0", () => {
    const built = [
      "options",
      "lead",
      "size",
      "cpr",
      "hr",
      "spo2",
      "nibp",
      "co2",
      "channel",
      "transmit",
    ];
    const later = MENU_IDS.filter((entry) => !built.includes(entry));
    for (const id of later) {
      expect(openMenu(id), id).toEqual({ kind: "placeholder", id });
    }
  });

  it("L15-CPR-004 opens the CPR Metronome menu as a defined menu on the active setting", () => {
    const opened = openMenu("cpr", {
      channel1: "II",
      cableSet: "none",
      sizeIndex: 2,
      cprSetting: "youthNoAirway",
      pacing: false,
    });
    expect(rowOf(opened)).toBe("youthNoAirway");
  });

  it("L15-SCR-050 L15-OPT-008 ignores the speed dial in the Not Implemented panel", () => {
    const placeholder = openMenu("notImplemented");
    expect(stepMenu(placeholder, { type: "rotate", delta: 1 })).toEqual(placeholder);
    expect(stepMenu(placeholder, { type: "press" })).toEqual(placeholder);
  });
});
