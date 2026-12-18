import { describe, expect, it } from "vitest";

import { softkeyMenuFor } from "../menus/area-hooks.js";
import { DEVICE_AREA_HOOKS } from "../menus/device-hooks.js";
import { monitoredPatient } from "../monitoring/fixtures.test-support.js";
import {
  click,
  dialPress,
  enterManual,
  powerOn,
  press,
  release,
  rotate,
  sendPatient,
  snapshotOf,
} from "./harness.test-support.js";
import {
  ASYNC_RIG_LOG,
  PADS_OFF,
  idleRig,
  logTexts,
  manualRig,
  selectSync,
} from "./manual-rig.test-support.js";
import { menuViewOf } from "./menu-view.js";
import { statusOf } from "./selectors/status.js";
import { highlightedId, storedMode, syncChanges, therapyOf } from "./sync-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

function menuOf(harness: Harness): ReturnType<typeof snapshotOf>["context"]["ui"]["softkeyMenu"] {
  return snapshotOf(harness).context.ui.softkeyMenu;
}

describe("opening and stepping", () => {
  it("C3-SYN-001 C3-SCR-056 SY01 Sync opens a menu with the rows Async., Sync., Auto Sync. on softkey 2, Auto Sync. highlighted at the start", () => {
    const harness = idleRig();
    click(harness, "soft2");
    const menu = menuOf(harness);
    expect(menu?.definition).toMatchObject({ id: "sync", slot: 2, modes: ["manual"] });
    expect(menu?.definition.entries.map((entry) => entry.id)).toEqual([
      "async",
      "sync",
      "autoSync",
    ]);
    expect(menu?.definition.entries.map((entry) => entry.textKey)).toEqual([
      "device.monitorC3.msg.syncAsync",
      "device.monitorC3.msg.syncSync",
      "device.monitorC3.msg.syncAuto",
    ]);
    expect(highlightedId(harness)).toBe("autoSync");
  });

  it("C3-SYN-001 highlights the active mode when the menu opens", () => {
    const harness = idleRig();
    for (const mode of ["async", "sync", "autoSync"] as const) {
      selectSync(harness, mode);
      click(harness, "soft2");
      expect(highlightedId(harness)).toBe(mode);
      click(harness, "back");
    }
  });

  it("C3-SYN-002 SY03 each further press moves the highlight one row up, cyclic, and restarts the timeout", () => {
    const harness = idleRig();
    click(harness, "soft2");
    const seen: (string | undefined)[] = [highlightedId(harness)];
    harness.clock.advanceBy(2900);
    for (let press = 0; press < 3; press += 1) {
      click(harness, "soft2");
      seen.push(highlightedId(harness));
      harness.clock.advanceBy(2900);
    }
    expect(seen).toEqual(["autoSync", "sync", "async", "autoSync"]);
    expect(menuOf(harness)).toBeDefined();
    harness.clock.advanceBy(100);
    expect(menuOf(harness)).toBeUndefined();
  });

  it("C3-SYN-003 SY04 the jog dial moves one row per detent, clockwise down, cyclic, and restarts the timeout", () => {
    const harness = idleRig();
    click(harness, "soft2");
    rotate(harness, 1);
    expect(highlightedId(harness)).toBe("async");
    rotate(harness, -1);
    expect(highlightedId(harness)).toBe("autoSync");
    rotate(harness, -1);
    expect(highlightedId(harness)).toBe("sync");
    harness.clock.advanceBy(2900);
    rotate(harness, 1, 2);
    harness.clock.advanceBy(2900);
    expect(menuOf(harness)).toBeDefined();
    expect(therapyOf(harness).energyJ).toBe(200);
  });

  it("C3-SYN-003 OQ-715 SY05 a jog press applies the highlighted mode and closes the menu at once", () => {
    const harness = idleRig();
    click(harness, "soft2");
    rotate(harness, -1);
    dialPress(harness);
    expect(menuOf(harness)).toBeUndefined();
    expect(storedMode(harness)).toBe("sync");
  });

  it("C3-SYN-003 SY05 the menu closes 3 s after the last press and the highlighted mode becomes active", () => {
    const harness = idleRig();
    click(harness, "soft2");
    click(harness, "soft2");
    click(harness, "soft2");
    harness.clock.advanceBy(2999);
    expect(storedMode(harness)).toBe("autoSync");
    expect(menuOf(harness)).toBeDefined();
    harness.clock.advanceBy(1);
    expect(menuOf(harness)).toBeUndefined();
    expect(storedMode(harness)).toBe("async");
  });

  it("C3-SYN-005 SY06 Back and a short press of Home close the menu without changing the mode", () => {
    const harness = idleRig();
    click(harness, "soft2");
    click(harness, "soft2");
    click(harness, "back");
    expect(menuOf(harness)).toBeUndefined();
    click(harness, "soft2");
    click(harness, "soft2");
    press(harness, "home");
    release(harness, "home");
    expect(menuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(10_000);
    expect(storedMode(harness)).toBe("autoSync");
    expect(syncChanges(harness)).toEqual([{ on: true, mode: "autoSync" }]);
  });

  it("C3-SYN-001 SY01 opens in the charging, ready and idle stages and not before the panel is drawn", () => {
    const harness = manualRig();
    click(harness, "manual");
    click(harness, "soft2");
    expect(menuOf(harness)).toBeUndefined();
    harness.clock.advanceBy(1500);
    click(harness, "charge");
    click(harness, "soft2");
    expect(menuOf(harness)?.definition.id).toBe("sync");
    click(harness, "back");
    harness.clock.advanceBy(5300);
    expect(therapyOf(harness).phase).toBe("ready");
    click(harness, "soft2");
    expect(menuOf(harness)?.definition.id).toBe("sync");
  });
});

describe("the sync menu only exists in manual mode", () => {
  it("C3-SYN-016 C3-SYN-001 softkeyMenuFor finds the sync menu on slot 2 of the manual view and in no other mode", () => {
    const harness = idleRig();
    const view = menuViewOf(snapshotOf(harness).context);
    expect(softkeyMenuFor(DEVICE_AREA_HOOKS, view, 2)?.id).toBe("sync");
    for (const mode of ["monitoring", "aed", "pacer"] as const) {
      expect(softkeyMenuFor(DEVICE_AREA_HOOKS, { ...view, mode }, 2)).toBeUndefined();
    }
  });

  it("C3-SYN-016 C3-SYN-020 SY22 the Sync softkey opens nothing outside manual mode, and the stored mode survives the other modes", () => {
    const harness = idleRig();
    selectSync(harness, "sync");
    for (const key of ["aed", "monitor", "pacer"] as const) {
      click(harness, key);
      click(harness, "soft2");
      expect(menuOf(harness)).toBeUndefined();
      expect(storedMode(harness)).toBe("sync");
    }
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    click(harness, "soft2");
    expect(highlightedId(harness)).toBe("sync");
  });
});

describe("applying a mode", () => {
  it("C3-SYN-017 SY20 each applied change is logged Sync setting: <text> and sent as syncChanged", () => {
    const harness = idleRig();
    selectSync(harness, "async");
    selectSync(harness, "sync");
    selectSync(harness, "autoSync");
    expect(logTexts(harness).slice(1)).toEqual([
      "Sync setting: Async",
      "Sync setting: Sync",
      "Sync setting: Auto",
    ]);
    expect(syncChanges(harness)).toEqual([
      { on: true, mode: "autoSync" },
      { on: false },
      { on: true, mode: "sync" },
      { on: true, mode: "autoSync" },
    ]);
  });

  it("C3-SYN-017 SY20 the same mode applied again changes nothing: no entry, no action", () => {
    const harness = idleRig();
    selectSync(harness, "autoSync");
    selectSync(harness, "autoSync");
    expect(logTexts(harness)).toEqual(["Defibrillator activated (Man.)"]);
    expect(syncChanges(harness)).toEqual([{ on: true, mode: "autoSync" }]);
  });

  it("C3-SYN-017 SY17 OQ-712 OQ-713 the first Manual entry of the mission sends syncChanged with Auto Sync and writes no entry; a later entry sends nothing", () => {
    const harness = manualRig();
    expect(syncChanges(harness)).toEqual([]);
    enterManual(harness);
    expect(syncChanges(harness)).toEqual([{ on: true, mode: "autoSync" }]);
    expect(logTexts(harness)).toEqual(["Defibrillator activated (Man.)"]);
    click(harness, "monitor");
    enterManual(harness);
    expect(syncChanges(harness)).toEqual([{ on: true, mode: "autoSync" }]);
  });

  it("C3-SYN-017 the syncChanged action carries the session time of the change", () => {
    const harness = idleRig();
    harness.clock.advanceBy(1234);
    selectSync(harness, "sync");
    const sent = harness.actions.filter((action) => action.type === "syncChanged");
    expect(sent.at(-1)).toEqual({
      type: "syncChanged",
      on: true,
      mode: "sync",
      at: harness.clock.now(),
    });
  });

  it("C3-SYN-015 C3-MAN-055 OQ-712 the mission starts with Auto Sync, the chosen mode is kept across re-entries and a new mission starts with Auto Sync again", () => {
    const harness = idleRig();
    expect(storedMode(harness)).toBe("autoSync");
    selectSync(harness, "async");
    click(harness, "monitor");
    enterManual(harness);
    expect(storedMode(harness)).toBe("async");
    expect(syncChanges(harness)).toEqual([{ on: true, mode: "autoSync" }, { on: false }]);
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    powerOn(harness);
    expect(storedMode(harness)).toBe("autoSync");
  });

  it("C3-SYN-015 C3-PWR-065 the status reports the stored mode while the device is on", () => {
    const harness = manualRig();
    expect(statusOf(snapshotOf(harness))).toMatchObject({ mode: "monitoring", sync: "autoSync" });
    enterManual(harness);
    selectSync(harness, "sync");
    expect(statusOf(snapshotOf(harness)).sync).toBe("sync");
    selectSync(harness, "async");
    expect(statusOf(snapshotOf(harness)).sync).toBe("async");
  });

  it("C3-SYN-015 C3-PWR-065 the status has no sync field while the device is off", () => {
    const harness = manualRig();
    click(harness, "on");
    click(harness, "soft4");
    harness.clock.advanceBy(6000);
    expect(statusOf(snapshotOf(harness))).not.toHaveProperty("sync");
  });

  it("C3-SYN-017 ASYNC_RIG_LOG lists the entry of the panel and the change to Async in that order", () => {
    const harness = idleRig();
    selectSync(harness, "async");
    expect(logTexts(harness)).toEqual(ASYNC_RIG_LOG);
  });
});

describe("the keys while the menu is open", () => {
  it("C3-CTL-057 SY07 Metronome applies the highlighted mode and opens the metronome menu", () => {
    const harness = idleRig();
    click(harness, "soft2");
    click(harness, "soft2");
    expect(highlightedId(harness)).toBe("sync");
    click(harness, "soft1");
    expect(storedMode(harness)).toBe("sync");
    expect(menuOf(harness)?.definition.id).toBe("metronome");
  });

  it("C3-CTL-057 SY02 Sync in the metronome menu applies its mode and opens the sync menu", () => {
    const harness = idleRig();
    click(harness, "soft1");
    click(harness, "soft2");
    expect(menuOf(harness)?.definition.id).toBe("sync");
    expect(highlightedId(harness)).toBe("autoSync");
  });

  it("C3-CTL-057 UI29 A3 to A7 that do not change the labels act and the menu stays open with its timer running", () => {
    const harness = idleRig();
    click(harness, "soft2");
    click(harness, "soft2");
    click(harness, "soft6");
    expect(menuOf(harness)).toBeDefined();
    click(harness, "soft7");
    expect(menuOf(harness)).toBeDefined();
    expect(therapyOf(harness).cpr.running).toBe(true);
    harness.clock.advanceBy(3000);
    expect(menuOf(harness)).toBeUndefined();
    expect(storedMode(harness)).toBe("sync");
  });

  it("C3-CTL-057 UI35 a softkey whose function changes the labels closes the menu without applying, then acts", () => {
    const harness = idleRig();
    click(harness, "charge");
    click(harness, "soft2");
    click(harness, "soft2");
    click(harness, "soft7");
    expect(menuOf(harness)).toBeUndefined();
    expect(storedMode(harness)).toBe("autoSync");
    expect(therapyOf(harness).phase).toBe("idle");
  });

  it("C3-CTL-057 UI36 C3-MAN-028 Charge and Shock act and the menu stays open", () => {
    const harness = idleRig();
    click(harness, "soft2");
    click(harness, "charge");
    expect(therapyOf(harness).phase).toBe("charging");
    expect(menuOf(harness)).toBeDefined();
    harness.clock.advanceBy(5300);
    expect(therapyOf(harness).phase).toBe("ready");
    click(harness, "soft2");
    press(harness, "shock");
    expect(therapyOf(harness).phase).toBe("syncHold");
    expect(menuOf(harness)).toBeDefined();
  });

  it.each(["aed", "analyse", "monitor", "pacer"] as const)(
    "C3-CTL-057 SY08 UI36 the %s key closes the menu without applying and then changes the mode",
    (key) => {
      const harness = idleRig();
      click(harness, "soft2");
      click(harness, "soft2");
      click(harness, key);
      expect(menuOf(harness)).toBeUndefined();
      expect(storedMode(harness)).toBe("autoSync");
      expect(snapshotOf(harness).context.mode).not.toBe("manual");
      harness.clock.advanceBy(10_000);
      expect(storedMode(harness)).toBe("autoSync");
    },
  );

  it("C3-CTL-057 UI36 On/Off closes the menu without applying", () => {
    const harness = idleRig();
    click(harness, "soft2");
    click(harness, "soft2");
    click(harness, "on");
    expect(menuOf(harness)).toBeUndefined();
    expect(storedMode(harness)).toBe("autoSync");
  });

  it("C3-CTL-057 C3-SCR-058 the jog dial moves the menu and not the energy while the menu is open", () => {
    const harness = idleRig();
    click(harness, "soft2");
    rotate(harness, 1, 4);
    expect(therapyOf(harness).energyJ).toBe(200);
    expect(therapyOf(harness).jogOnEnergy).toBe(true);
  });

  it("C3-SND-013 C3-SYN-019 a mode change, the menu and its closing start and stop no tone", () => {
    const harness = idleRig();
    const before = harness.effects.filter(
      (effect) => effect.type === "playTone" || effect.type === "stopTone",
    ).length;
    selectSync(harness, "sync");
    click(harness, "soft2");
    harness.clock.advanceBy(3000);
    expect(
      harness.effects.filter((effect) => effect.type === "playTone" || effect.type === "stopTone"),
    ).toHaveLength(before);
  });

  it("C3-SYN-001 the sync menu opens with the pads off the patient too", () => {
    const harness = idleRig();
    sendPatient(harness, monitoredPatient(PADS_OFF));
    click(harness, "soft2");
    expect(menuOf(harness)?.definition.id).toBe("sync");
  });
});
