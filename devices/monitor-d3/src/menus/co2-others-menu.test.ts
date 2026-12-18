import { afterEach, describe, expect, it } from "vitest";

import { co2SettingsOf } from "../machine/measurement-selectors.js";
import { noticeShown } from "../machine/selectors.js";
import { panelFocus, panelOf, press, pressPanelItem, turn } from "../machine/ui.test-support.js";
import { DEVICE_MENUS } from "./device-menus.js";
import {
  columnOf,
  knobOrder,
  openBlockMenu,
  pickIndex,
  runningWith,
} from "./menu-block.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";
import type { ProfilePatch } from "../machine/ui.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device with the CO2 `Others` panel open. */
function others(patch: ProfilePatch = {}): MachineRig {
  const rig = runningWith("monitor", patch);
  rigs.push(rig);
  openBlockMenu(rig, "co2Block");
  pressPanelItem(rig, "others");
  return rig;
}

const LEAVES = ["autoStandby", "o2Compen", "n2oCompen", "aaCompen", "btpsCompensation"] as const;

describe("MonitorD3 CO2 Others menu", () => {
  it("D3-CO2-017 Others >> opens the panel Others: Wave Type, Auto Standby, O2 Compen, N2O Compen, AA Compen, BTPS Compensation, then Previous Menu and Exit", () => {
    const rig = others();
    expect(panelOf(rig)).toBe("co2Others");
    expect(columnOf("co2Others", 0)).toEqual(["waveType", ...LEAVES]);
    expect(DEVICE_MENUS.get("co2Others")?.footer).toBe("previousExit");
    expect(knobOrder(rig)).toEqual(["waveType", ...LEAVES, "previous", "exit"]);
  });

  it("D3-CO2-017 the panel opens with Wave Type focused", () => {
    expect(panelFocus(others())).toBe("waveType");
  });

  it.each([
    [0, "draw"],
    [1, "fill"],
  ] as const)("D3-CO2-009 the choice %i of Wave Type is %s and applies at once", (index, type) => {
    const rig = others();
    pickIndex(rig, "waveType", index);
    expect(co2SettingsOf(rig.snapshot()).waveType).toBe(type);
    expect(panelOf(rig)).toBe("co2Others");
  });

  it("D3-CO2-009 the Wave Type list stops at Draw and Fill", () => {
    const rig = others();
    pickIndex(rig, "waveType", 9);
    expect(co2SettingsOf(rig.snapshot()).waveType).toBe("fill");
    pickIndex(rig, "waveType", -9);
    expect(co2SettingsOf(rig.snapshot()).waveType).toBe("draw");
  });

  it("D3-SET-155 D3-CO2-009 Wave Type opens on the profile value: Fill", () => {
    const rig = others({ co2: { waveType: "fill" } });
    pressPanelItem(rig, "waveType");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "list", index: 1 });
  });

  it.each(LEAVES)(
    "D3-CO2-017 D3-OPT-060 %s shows the Not Implemented notice and the panel, the focus and every value stay",
    (item) => {
      const rig = others({ co2: { waveType: "fill" } });
      const before = rig.snapshot().context.traineeSettings;
      pressPanelItem(rig, item);
      expect(noticeShown(rig.snapshot())).toBe(true);
      expect(panelOf(rig)).toBe("co2Others");
      expect(panelFocus(rig)).toBe(item);
      expect(rig.snapshot().context.traineeSettings).toEqual(before);
    },
  );

  it("D3-CO2-017 Wave Type shows no notice", () => {
    const rig = others();
    pickIndex(rig, "waveType", 1);
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-CO2-017 Previous Menu returns to CO2 Setup with the focus on Others >>", () => {
    const rig = others();
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("co2Setup");
    expect(panelFocus(rig)).toBe("others");
  });

  it("D3-CO2-017 Previous Menu of a kPa profile returns to the kPa CO2 Setup", () => {
    const rig = others({ co2: { unit: "kPa" } });
    pressPanelItem(rig, "previous");
    expect(panelOf(rig)).toBe("co2SetupKpa");
    expect(panelFocus(rig)).toBe("others");
  });

  it("D3-CO2-017 Exit leaves every panel and gives the cursor back to the block", () => {
    const rig = others();
    turn(rig, 7);
    expect(panelFocus(rig)).toBe("exit");
    press(rig);
    expect(panelOf(rig)).toBeUndefined();
    expect(rig.snapshot().context.focus).toBe("co2Block");
  });
});
