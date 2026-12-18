import { afterEach, describe, expect, it } from "vitest";

import { softKeySlotsOf } from "./input-selectors.js";
import { createRunningRig, withBattery, withMains } from "./machine-rig.test-support.js";
import { batteryDepletedDialog, noticeShown } from "./selectors.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  for (const rig of rigs.splice(0)) {
    rig.stop();
  }
});

/** A running device with the soft-key source of the device itself. */
function running(position: "monitor" | "manual" | "pacer" | "aed"): MachineRig {
  const rig = createRunningRig(position);
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 soft keys of the running device", () => {
  it("D3-SCR-057 D3-CTL-022 D3-ALM-160 in Monitor mode the slots are Freeze, Trends and Alarm Reset", () => {
    const labels = softKeySlotsOf(running("monitor").snapshot()).map((slot) => slot.labelKey);
    expect(labels).toEqual([
      "device.monitorD3.softkey.freeze",
      "device.monitorD3.softkey.trends",
      "device.monitorD3.softkey.alarmReset",
    ]);
  });

  it("D3-SCR-057 D3-OPT-008 a press on Freeze or Trends shows the Not Implemented notice with the key tone; Alarm Reset shows no notice", () => {
    const rig = running("monitor");
    rig.send({ type: "press.soft1" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    expect(rig.sound.plays.filter((play) => play.id === "tone-key")).toHaveLength(1);
    rig.advance(3000);
    expect(noticeShown(rig.snapshot())).toBe(false);
    rig.send({ type: "press.soft2" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(3000);
    rig.send({ type: "press.soft3" });
    expect(noticeShown(rig.snapshot())).toBe(false);
  });

  it.each(["manual", "pacer", "aed"] as const)(
    "D3-CTL-022 in %s mode a blank soft key does nothing",
    (position) => {
      const rig = running(position);
      rig.send({ type: "press.soft1" });
      expect(noticeShown(rig.snapshot())).toBe(false);
    },
  );

  it("D3-PWR-046 D3-SCR-057 the depleted dialog takes no input and every control acts as without it: Freeze and Trends stay and show the notice, Alarm Reset shows no notice", () => {
    const rig = createRunningRig("monitor", { setup: withBattery(1, withMains(false)) });
    rigs.push(rig);
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
    expect(softKeySlotsOf(rig.snapshot()).map((slot) => slot.labelKey)).toEqual([
      "device.monitorD3.softkey.freeze",
      "device.monitorD3.softkey.trends",
      "device.monitorD3.softkey.alarmReset",
    ]);
    rig.send({ type: "press.soft1" });
    expect(noticeShown(rig.snapshot())).toBe(true);
    rig.advance(3000);
    rig.send({ type: "press.soft3" });
    expect(noticeShown(rig.snapshot())).toBe(false);
    expect(batteryDepletedDialog(rig.snapshot())).toBe(true);
  });
});
