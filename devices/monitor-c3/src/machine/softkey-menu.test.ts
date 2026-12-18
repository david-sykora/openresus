import { describe, expect, it } from "vitest";

import {
  click,
  dialPress,
  inState,
  powerOn,
  press,
  profileWith,
  release,
  rotate,
  snapshotOf,
  startMachine,
} from "./harness.test-support.js";
import { QRS_MENU, TEST_HOOKS } from "./hooks.test-support.js";
import { menuModelOf } from "./selectors/menu-model.js";

import type { Harness } from "./harness.test-support.js";

function started(key: "on" | "aed" | "manual" = "on"): Harness {
  const harness = startMachine({ hooks: TEST_HOOKS });
  powerOn(harness, key);
  return harness;
}

function menu(harness: Harness): ReturnType<typeof menuModelOf> {
  return menuModelOf(snapshotOf(harness));
}

/** The entry highlighted in the open softkey menu. */
function entry(harness: Harness): string | undefined {
  const model = menu(harness);
  return model?.kind === "softkey" ? model.entries.at(model.highlightedEntry) : undefined;
}

/** The entries the menu applied, in order, read from the events the machine processed. */
function applied(harness: Harness): readonly string[] {
  return harness.events.filter((type) => type === "softkeyMenu.apply");
}

describe("opening and stepping a softkey menu", () => {
  it("C3-SCR-058 UI24 the first press opens the menu with the initial highlight of the owning area and removes the highlight", () => {
    const harness = started();
    rotate(harness, 1);
    click(harness, "soft1");
    expect(inState(harness, { on: { ui: { menu: { softkeyMenu: "browse" } } } })).toBe(true);
    expect(menu(harness)).toMatchObject({ kind: "softkey", menuId: "qrs", slot: 1 });
    expect(entry(harness)).toBe("off");
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-SCR-058 MO01 the QRS menu applies Off at once when it opens (C3-ECG-024)", () => {
    const harness = started();
    harness.events.length = 0;
    click(harness, "soft1");
    expect(applied(harness)).toHaveLength(1);
  });

  it("C3-SCR-058 UI25 MO02 each further press of the same softkey moves the highlight one entry up, wrapping from 10 to Off, and applies it at once", () => {
    const harness = started();
    click(harness, "soft1");
    harness.events.length = 0;
    const seen: (string | undefined)[] = [];
    for (let press = 0; press < 5; press += 1) {
      click(harness, "soft1");
      seen.push(entry(harness));
    }
    expect(seen).toEqual(["4", "6", "8", "10", "off"]);
    expect(applied(harness)).toHaveLength(5);
  });

  it("C3-SCR-057 C3-SCR-056 opens the metronome-like menu in AED and manual mode and the sync-like menu in manual mode only", () => {
    const aed = started("aed");
    click(aed, "soft1");
    expect(menu(aed)).toMatchObject({ menuId: "metronome" });
    const manual = started("manual");
    click(manual, "soft2");
    expect(menu(manual)).toMatchObject({ menuId: "sync", slot: 2 });
    const monitoring = started();
    click(monitoring, "soft2");
    expect(menu(monitoring)).toBeUndefined();
  });

  it("C3-SCR-058 MO06 opens no menu while the setup disables it: the softkey has no effect", () => {
    const harness = startMachine({
      hooks: TEST_HOOKS,
      setup: profileWith({ qrsPulseTone: { enabled: false } }),
    });
    powerOn(harness);
    click(harness, "soft1");
    expect(menu(harness)).toBeUndefined();
  });

  it("C3-SCR-058 UI25 CP03 steps the metronome-like menu up past the row that a press skips", () => {
    const harness = started("manual");
    click(harness, "soft1");
    expect(entry(harness)).toBe("off");
    const seen: (string | undefined)[] = [];
    for (let press = 0; press < 4; press += 1) {
      click(harness, "soft1");
      seen.push(entry(harness));
    }
    expect(seen).toEqual(["adult30", "childCont", "off", "adult30"]);
  });
});

describe("what the view draws", () => {
  it("C3-SCR-057 gives the view the softkey slot and the entries from the top row to the bottom row, with the highlight", () => {
    const harness = started();
    click(harness, "soft1");
    expect(menu(harness)).toEqual({
      kind: "softkey",
      menuId: "qrs",
      slot: 1,
      entries: ["10", "8", "6", "4", "off"],
      items: QRS_MENU.entries,
      highlightedEntry: 4,
      editing: undefined,
    });
  });
});

describe("moving the highlight with the jog dial", () => {
  it("C3-CTL-039 MO04 a clockwise detent moves the QRS highlight up to the larger volume, applies it at once and stops at the ends", () => {
    const harness = started();
    click(harness, "soft1");
    harness.events.length = 0;
    rotate(harness, 1);
    expect(entry(harness)).toBe("4");
    expect(applied(harness)).toHaveLength(1);
    rotate(harness, 1, 10);
    expect(entry(harness)).toBe("10");
    rotate(harness, -1, 10);
    expect(entry(harness)).toBe("off");
  });

  it("C3-SCR-058 UI26 CP04 SY04 a clockwise detent moves the other menus down and wraps", () => {
    const harness = started("manual");
    click(harness, "soft1");
    rotate(harness, 1);
    expect(entry(harness)).toBe("volume");
    rotate(harness, -1);
    expect(entry(harness)).toBe("off");
  });
});

describe("closing a softkey menu", () => {
  it("C3-SCR-059 UI27 CP06 closes 3 s after the last softkey press or detent and applies the highlighted entry", () => {
    const harness = started("manual");
    click(harness, "soft2");
    rotate(harness, -1);
    harness.events.length = 0;
    harness.clock.advanceBy(2999);
    expect(menu(harness)).toBeDefined();
    harness.clock.advanceBy(1);
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(1);
  });

  it("C3-SCR-059 UI25 UI26 every softkey press and every detent restarts the 3 s", () => {
    const harness = started("manual");
    click(harness, "soft2");
    harness.clock.advanceBy(2000);
    click(harness, "soft2");
    harness.clock.advanceBy(2000);
    rotate(harness, 1);
    harness.clock.advanceBy(2999);
    expect(menu(harness)).toBeDefined();
    harness.clock.advanceBy(1);
    expect(menu(harness)).toBeUndefined();
  });

  it("C3-SCR-059 MO03 the QRS menu closes after 3 s and the applied volume stays: it applies nothing more", () => {
    const harness = started();
    click(harness, "soft1");
    rotate(harness, 1);
    harness.events.length = 0;
    harness.clock.advanceBy(3000);
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(0);
  });

  it("C3-SCR-058 UI27 SY05 a jog press applies the highlighted entry and closes the menu", () => {
    const harness = started("manual");
    click(harness, "soft2");
    rotate(harness, 1);
    harness.events.length = 0;
    dialPress(harness);
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(1);
    harness.clock.advanceBy(10_000);
    expect(applied(harness)).toHaveLength(1);
  });

  it("C3-SCR-059 UI28 MO05 SY06 CP12 Back and a short press of Home close the menu without applying", () => {
    for (const key of ["back", "home"] as const) {
      const harness = started("manual");
      click(harness, "soft2");
      rotate(harness, 1);
      harness.events.length = 0;
      click(harness, key);
      expect(menu(harness)).toBeUndefined();
      expect(applied(harness)).toHaveLength(0);
    }
  });

  it("C3-SCR-059 MO05 Back, Home and a jog press only close the QRS menu: its volume was applied already", () => {
    for (const close of [
      (harness: Harness): void => {
        click(harness, "back");
      },
      (harness: Harness): void => {
        click(harness, "home");
      },
      (harness: Harness): void => {
        dialPress(harness);
      },
    ]) {
      const harness = started();
      click(harness, "soft1");
      rotate(harness, 1);
      harness.events.length = 0;
      close(harness);
      expect(menu(harness)).toBeUndefined();
      expect(applied(harness)).toHaveLength(0);
    }
  });

  it("C3-SCR-060 applies an entry in the next frame: no timer, no delay between the jog press and the event", () => {
    const harness = started("manual");
    click(harness, "soft2");
    rotate(harness, 1);
    const timers = harness.clock.pendingTimerCount();
    dialPress(harness);
    expect(applied(harness)).toHaveLength(1);
    expect(harness.clock.pendingTimerCount()).toBeLessThan(timers);
  });
});

describe("a row that holds a number", () => {
  function inVolumeEdit(): Harness {
    const harness = started("manual");
    click(harness, "soft1");
    rotate(harness, 1);
    dialPress(harness);
    return harness;
  }

  it("C3-SCR-058 CP07 a jog press on the Volume row starts editing it", () => {
    const harness = inVolumeEdit();
    expect(inState(harness, { on: { ui: { menu: { softkeyMenu: "volumeEdit" } } } })).toBe(true);
    expect(menu(harness)).toMatchObject({ kind: "softkey", editing: 7 });
  });

  it("C3-SCR-058 CP08 a detent changes the number by one within 3 to 10", () => {
    const harness = inVolumeEdit();
    rotate(harness, 1);
    expect(menu(harness)).toMatchObject({ editing: 8 });
    rotate(harness, 1, 10);
    expect(menu(harness)).toMatchObject({ editing: 10 });
    rotate(harness, -1, 20);
    expect(menu(harness)).toMatchObject({ editing: 3 });
  });

  it("C3-SCR-058 CP09 a jog press confirms the number for the owning area and closes the menu", () => {
    const harness = inVolumeEdit();
    rotate(harness, 1);
    harness.events.length = 0;
    dialPress(harness);
    expect(harness.events).toContain("softkeyMenu.number");
    expect(menu(harness)).toBeUndefined();
  });

  it("C3-SCR-058 CP10 Back leaves editing and the old number stays", () => {
    const harness = inVolumeEdit();
    rotate(harness, 1);
    click(harness, "back");
    expect(inState(harness, { on: { ui: { menu: { softkeyMenu: "browse" } } } })).toBe(true);
    expect(menu(harness)).toMatchObject({ editing: undefined });
  });

  it("C3-SCR-058 OQ-526 a further press of the menu's softkey leaves editing without a change and steps the highlight up", () => {
    const harness = inVolumeEdit();
    rotate(harness, 1);
    click(harness, "soft1");
    expect(inState(harness, { on: { ui: { menu: { softkeyMenu: "browse" } } } })).toBe(true);
    expect(menu(harness)).toMatchObject({ editing: undefined, highlightedEntry: 3 });
    harness.events.length = 0;
    harness.clock.advanceBy(3000);
    expect(harness.events).not.toContain("softkeyMenu.number");
  });

  it("C3-SCR-059 CP11 the 3 s timeout closes the menu without a number; CP06 the Volume row applies nothing", () => {
    const harness = inVolumeEdit();
    rotate(harness, 1);
    harness.events.length = 0;
    harness.clock.advanceBy(3000);
    expect(menu(harness)).toBeUndefined();
    expect(harness.events).not.toContain("softkeyMenu.number");
    expect(applied(harness)).toHaveLength(0);
  });

  it("C3-SCR-059 CP06 the 3 s timeout on the Volume row applies nothing", () => {
    const harness = started("manual");
    click(harness, "soft1");
    rotate(harness, 1);
    harness.events.length = 0;
    harness.clock.advanceBy(3000);
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(0);
  });
});

describe("other softkeys and keys while a softkey menu is open", () => {
  it("C3-SCR-058 UI35 the softkey of another softkey menu applies the open menu and opens its own", () => {
    const harness = started("manual");
    click(harness, "soft1");
    rotate(harness, -1);
    harness.events.length = 0;
    click(harness, "soft2");
    expect(applied(harness)).toHaveLength(1);
    expect(menu(harness)).toMatchObject({ menuId: "sync" });
  });

  it("C3-SCR-058 UI35 a softkey that changes the softkey labels closes the menu without applying", () => {
    const harness = started("manual");
    click(harness, "soft1");
    rotate(harness, -1);
    harness.events.length = 0;
    click(harness, "soft6");
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(0);
  });

  it("C3-SCR-058 UI29 any other softkey acts below and the menu stays open with its timer running", () => {
    const harness = started("manual");
    click(harness, "soft2");
    harness.clock.advanceBy(1500);
    click(harness, "soft4");
    click(harness, "soft7");
    expect(menu(harness)).toMatchObject({ menuId: "sync" });
    harness.clock.advanceBy(1499);
    expect(menu(harness)).toBeDefined();
    harness.clock.advanceBy(1);
    expect(menu(harness)).toBeUndefined();
  });

  it("C3-SCR-058 UI36 C3-CTL-011 On/Off closes the menu without applying and opens its prompt", () => {
    const harness = started("manual");
    click(harness, "soft2");
    rotate(harness, 1);
    harness.events.length = 0;
    click(harness, "on");
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(0);
    expect(inState(harness, { on: { prompt: { offPrompt: "normal" } } })).toBe(true);
  });

  it("C3-SCR-058 UI36 a key that changes the mode closes the menu without applying, then acts", () => {
    const harness = started("manual");
    click(harness, "soft2");
    harness.events.length = 0;
    click(harness, "aed");
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(0);
    expect(inState(harness, { on: { mode: "aed" } })).toBe(true);
  });

  it("C3-SCR-058 UI36 C3-MAN-028 Charge and Shock keep the menu open when they change no mode", () => {
    const harness = started("manual");
    click(harness, "soft2");
    click(harness, "charge");
    click(harness, "shock");
    expect(menu(harness)).toMatchObject({ menuId: "sync" });
  });

  it("C3-SCR-058 UI36 UI32 a short press of Monitor in manual mode closes the menu and selects monitoring mode", () => {
    const harness = started("manual");
    click(harness, "soft2");
    click(harness, "monitor");
    expect(menu(harness)).toBeUndefined();
    expect(inState(harness, { on: { mode: "monitoring" } })).toBe(true);
  });

  it("C3-SCR-073 UI41 a mode change closes the menu without applying it", () => {
    const harness = started();
    click(harness, "soft1");
    rotate(harness, 1);
    harness.events.length = 0;
    click(harness, "pacer");
    expect(menu(harness)).toBeUndefined();
    expect(applied(harness)).toHaveLength(0);
  });

  it("C3-SCR-073 UI36 the press of Monitor alone leaves the menu open: the short press acts at the release", () => {
    const harness = started("manual");
    click(harness, "soft2");
    press(harness, "monitor");
    expect(menu(harness)).toBeDefined();
    release(harness, "monitor");
    expect(menu(harness)).toBeUndefined();
  });
});
