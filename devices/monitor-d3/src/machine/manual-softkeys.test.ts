import { describe, expect, it } from "vitest";

import { alarmResetOfferedIn, alarmStateNameOf } from "./alarm-selectors.js";
import { chargeFully, manualRig, softLabels, tapKey } from "./manual-rig.test-support.js";

const DISARM = "device.monitorD3.softkey.disarm";
const ENTER = "device.monitorD3.softkey.enterSync";
const EXIT = "device.monitorD3.softkey.exitSync";
const RESET = "device.monitorD3.softkey.alarmReset";

describe("MonitorD3 Manual Defib soft keys", () => {
  it("D3-MAN-056 ready, sync off: soft1 blank, soft2 Enter Sync, soft3 blank while the alarms are off", () => {
    const rig = manualRig();
    expect(alarmStateNameOf(rig.snapshot().context)).toBe("off");
    expect(softLabels(rig)).toEqual([undefined, ENTER, undefined]);
  });

  it.each(["charging", "charged"] as const)(
    "D3-MAN-031 D3-MAN-056 %s: soft1 Disarm, soft2 keeps Enter Sync",
    (phase) => {
      const rig = manualRig();
      tapKey(rig, "charge");
      rig.advance(phase === "charging" ? 500 : 2900);
      expect(softLabels(rig)).toEqual([DISARM, ENTER, undefined]);
    },
  );

  it("D3-MAN-056 D3-SYN-004 D3-SYN-006 sync on: soft2 Exit Sync and soft3 Alarm Reset; sync on with a charge adds Disarm", () => {
    const rig = manualRig();
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    expect(softLabels(rig)).toEqual([undefined, EXIT, RESET]);
    tapKey(rig, "charge");
    rig.advance(100);
    expect(softLabels(rig)).toEqual([DISARM, EXIT, RESET]);
  });

  it("D3-MAN-056 D3-SYN-007 Exit Sync: soft2 Enter Sync again and soft3 blank because the alarms are off again", () => {
    const rig = manualRig();
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    rig.send({ type: "sync.exit" });
    expect(softLabels(rig)).toEqual([undefined, ENTER, undefined]);
    expect(alarmResetOfferedIn(rig.snapshot().context)).toBe(false);
  });

  it("D3-SYN-001 the confirmation dialog: soft1 blank, soft2 Confirm, soft3 Cancel", () => {
    const rig = manualRig();
    rig.send({ type: "press.soft2" });
    rig.send({ type: "release.soft2" });
    expect(softLabels(rig)).toEqual([
      undefined,
      "device.monitorD3.softkey.confirm",
      "device.monitorD3.softkey.cancel",
    ]);
  });

  it("D3-MAN-058 the labels change in the frame of the state that changes them: Disarm appears with charging and goes with Charge Removed and Shock Delivered", () => {
    const rig = manualRig();
    expect(softLabels(rig)[0]).toBeUndefined();
    tapKey(rig, "charge");
    expect(softLabels(rig)[0]).toBe(DISARM);
    rig.advance(2900);
    rig.send({ type: "therapy.disarm" });
    expect(softLabels(rig)[0]).toBeUndefined();
    chargeFully(rig);
    expect(softLabels(rig)[0]).toBe(DISARM);
    tapKey(rig, "shock");
    expect(softLabels(rig)[0]).toBeUndefined();
  });

  it("D3-MAN-057 D3-CTL-022 the soft keys act as their labels say: Disarm removes the charge, Enter Sync opens the dialog, Exit Sync switches sync off", () => {
    const rig = manualRig();
    tapKey(rig, "charge");
    tapKey(rig, "soft1");
    expect(rig.snapshot().context.therapy.charge).toBeUndefined();
    tapKey(rig, "soft2");
    expect(rig.snapshot().context.dialog?.kind).toBe("answers");
    tapKey(rig, "soft2");
    expect(rig.snapshot().context.therapy.manual?.sync.on).toBe(true);
    tapKey(rig, "soft2");
    expect(rig.snapshot().context.therapy.manual?.sync.on).toBe(false);
  });

  it("D3-MAN-057 the Alarm Reset soft key plays the key tone and keeps the alarm state", () => {
    const rig = manualRig();
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    const tones = rig.sound.plays.filter((play) => play.id === "tone-key").length;
    tapKey(rig, "soft3");
    expect(rig.sound.plays.filter((play) => play.id === "tone-key")).toHaveLength(tones + 1);
    expect(rig.snapshot().context.alarmState.name).toBe("normal");
  });

  it("D3-MAN-056 a blank soft key is inactive: no tone, no effect", () => {
    const rig = manualRig();
    const before = rig.log.length;
    tapKey(rig, "soft1");
    tapKey(rig, "soft3");
    expect(rig.log.slice(before)).toEqual([]);
  });
});
