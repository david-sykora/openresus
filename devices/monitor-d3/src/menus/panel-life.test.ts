import { afterEach, describe, expect, it } from "vitest";

import { brightnessOf, modeOf } from "../machine/selectors.js";
import {
  cursorOf,
  focusPanelItem,
  panelFocus,
  panelOf,
  press,
  runningOn,
  tap,
  turn,
} from "../machine/ui.test-support.js";
import { TEST_MENUS } from "./test-menus.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device that knows the test menus; the brightness of the profile is 3, so the fields start on a value of their range. */
function running(access: "direct" | "confirmed" = "direct"): MachineRig {
  const rig = runningOn("monitor", { brightness: 3, therapyAccess: access }, { menus: TEST_MENUS });
  rigs.push(rig);
  return rig;
}

/** Opens the root test menu from the main screen. */
function openRoot(rig: MachineRig): void {
  rig.send({ type: "panel.open", menu: "root" });
}

describe("MonitorD3 panel life", () => {
  it("D3-SCR-075 MN21 the menu key closes the panel and discards a numeric edit that was not applied", () => {
    const rig = running();
    openRoot(rig);
    focusPanelItem(rig, "number");
    press(rig);
    turn(rig, 1);
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 4 });
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
    expect(brightnessOf(rig.snapshot())).toBe(3);
  });

  it("D3-SCR-075 MN21 the menu key closes the panel and discards a list edit that was not applied", () => {
    const rig = running();
    openRoot(rig);
    focusPanelItem(rig, "list");
    press(rig);
    turn(rig, -1);
    tap(rig, "menu");
    expect(panelOf(rig)).toBeUndefined();
    expect(brightnessOf(rig.snapshot())).toBe(3);
  });

  it("D3-SCR-075 MN21 MN20 the cursor returns after the menu key as after Exit", () => {
    const rig = running();
    turn(rig, 2);
    openRoot(rig);
    expect(cursorOf(rig)).toBe("ecg1Lead");
    tap(rig, "menu");
    expect(cursorOf(rig)).toBe("ecg1Lead");
  });

  it("D3-SCR-075 MN23 a dialog replaces an open panel and discards an edit without applying it; the panel is not restored", () => {
    const rig = running("confirmed");
    openRoot(rig);
    focusPanelItem(rig, "number");
    press(rig);
    turn(rig, 1);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(panelOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.dialog).toBeDefined();
    expect(brightnessOf(rig.snapshot())).toBe(3);
    tap(rig, "soft3");
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-SCR-066 MN25 when the owner closes the dialog the cursor returns to its element", () => {
    const rig = running("confirmed");
    turn(rig, 3);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(cursorOf(rig)).toBe("ecg1Gain");
    tap(rig, "soft3");
    expect(rig.snapshot().context.dialog).toBeUndefined();
    expect(cursorOf(rig)).toBe("ecg1Gain");
  });

  it("D3-SCR-083 D3-SCR-075 MN26 a mode entry closes the panel, the list, the edit and the dialog without applying and the cursor goes home of the new mode", () => {
    const rig = running();
    turn(rig, 4);
    openRoot(rig);
    focusPanelItem(rig, "list");
    press(rig);
    expect(rig.snapshot().context.panel?.edit).toBeDefined();
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(panelOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(modeOf(rig.snapshot())).toBe("aed");
    expect(cursorOf(rig)).toBe("ecg1Gain");
    expect(brightnessOf(rig.snapshot())).toBe(3);
  });

  it("D3-PWR-021 MN26 the start of the switch-off delay closes every panel, edit and dialog and clears the cursor; the end of the delay keeps nothing", () => {
    const rig = running("confirmed");
    openRoot(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(rig.snapshot().context.focus).toBeUndefined();
    rig.advance(11_000);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(4000);
    expect(rig.snapshot().context.panel).toBeUndefined();
    expect(cursorOf(rig)).toBe("category");
  });

  it("D3-SCR-072 a panel that is not in the catalogue does not open", () => {
    const rig = running();
    rig.send({ type: "panel.open", menu: "nothing" });
    expect(panelOf(rig)).toBeUndefined();
  });

  it("D3-SCR-071 a panel opened from the main screen starts on its first control", () => {
    const rig = running();
    openRoot(rig);
    expect(panelFocus(rig)).toBe("run");
  });
});
