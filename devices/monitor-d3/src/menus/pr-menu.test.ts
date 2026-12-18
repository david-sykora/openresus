import { afterEach, describe, expect, it } from "vitest";

import { ecgOf } from "../machine/monitoring.test-support.js";
import { noticeShown } from "../machine/selectors.js";
import { panelFocus, panelOf, press, pressPanelItem, turn } from "../machine/ui.test-support.js";
import { DEVICE_MENUS } from "./device-menus.js";
import { columnOf, knobOrder, openBlockMenu, runningWith } from "./menu-block.test-support.js";

import type { MachineRig } from "../machine/machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device with `PR Setup` open on the prBlock. */
function prSetup(mode: "monitor" | "manual" | "pacer" = "monitor"): MachineRig {
  const rig = runningWith(mode, mode === "manual" ? { monitorPara: "spo2" } : {});
  rigs.push(rig);
  openBlockMenu(rig, "prBlock");
  return rig;
}

describe("MonitorD3 PR Setup", () => {
  it.each(["monitor", "manual", "pacer"] as const)(
    "D3-SPO-023 in %s mode PR Setup opens on the prBlock with Para. Alarm >> focused, the first control",
    (mode) => {
      const rig = prSetup(mode);
      expect(panelOf(rig)).toBe("prSetup");
      expect(panelFocus(rig)).toBe("paraAlarm");
    },
  );

  it("D3-SPO-023 the menu has Para. Alarm >> and QRS Volume and Exit alone across the bottom", () => {
    expect(columnOf("prSetup", 0)).toEqual(["paraAlarm", "qrsVolume"]);
    expect(DEVICE_MENUS.get("prSetup")?.footer).toBe("exit");
  });

  it("D3-SPO-023 D3-ALM-186 Para. Alarm >> is enabled and opens the table of the PR row; no notice shows", () => {
    const rig = prSetup();
    expect(knobOrder(rig)).toEqual(["paraAlarm", "qrsVolume", "exit"]);
    press(rig);
    expect(panelOf(rig)).toBe("paraAlarmPr");
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it("D3-ECG-070 D3-SPO-023 QRS Volume 0 to 10 stops at its ends and is the one setting of the ECG Others panel", () => {
    const rig = prSetup();
    pressPanelItem(rig, "qrsVolume");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 2 });
    turn(rig, 20);
    press(rig);
    expect(ecgOf(rig).qrsVolume).toBe(10);
    pressPanelItem(rig, "qrsVolume");
    turn(rig, -20);
    press(rig);
    expect(ecgOf(rig).qrsVolume).toBe(0);
    pressPanelItem(rig, "qrsVolume");
    turn(rig, 1);
    press(rig);
    expect(ecgOf(rig).qrsVolume).toBe(1);
  });

  it("D3-SET-107 D3-SPO-023 a profile QRS Volume is the value the field opens on", () => {
    const rig = runningWith("monitor", { ecg: { qrsVolume: 7 } });
    rigs.push(rig);
    openBlockMenu(rig, "prBlock");
    pressPanelItem(rig, "qrsVolume");
    expect(rig.snapshot().context.panel?.edit).toMatchObject({ kind: "number", value: 7 });
  });
});
