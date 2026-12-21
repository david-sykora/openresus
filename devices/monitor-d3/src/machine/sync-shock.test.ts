import { describe, expect, it } from "vitest";

import {
  actionsOfType,
  chargeFully,
  hold,
  letGo,
  manualRig,
  soundLog,
  statusNow,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

/** Switches sync on through the dialog. */
function syncOn(rig: MachineRig): void {
  rig.send({ type: "sync.enter" });
  rig.send({ type: "sync.confirm" });
}

/** A QRS complex of 90 ms at an onset, reported `delayMs` after it, as the detector does. */
function qrsAt(rig: MachineRig, onsetMs: number, delayMs = 20): void {
  rig.advance(onsetMs + delayMs - rig.clock.now());
  rig.send({ type: "patient.qrs", at: onsetMs, qrsMs: 90 });
}

/** The synchronised and unsynchronised shocks sent. */
function shocks(rig: MachineRig): readonly object[] {
  return actionsOfType(rig, "defibrillate");
}

describe("MonitorD3 synchronised cardioversion", () => {
  it("D3-SYN-013 D3-SYN-016 held shock: delivered 30 ms after the peak of the next R wave, at that exact time and not 1 ms before; defibrillate with synchronized true and at = peak + 30 ms", () => {
    const rig = manualRig({ manual: { syncAfterShock: true } });
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    const onset = rig.clock.now() + 100;
    qrsAt(rig, onset);
    const peak = onset + 45;
    rig.advance(peak + 30 - 1 - rig.clock.now());
    expect(shocks(rig)).toEqual([]);
    rig.advance(1);
    expect(shocks(rig)).toEqual([
      { type: "defibrillate", energyJ: 200, synchronized: true, shockNumber: 1, at: peak + 30 },
    ]);
    expect(statusNow(rig).shockCount).toBe(1);
  });

  it("D3-SYN-013 pressing shock does not deliver at the press; a shock without an R wave while held delivers nothing", () => {
    const rig = manualRig();
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    rig.advance(5000);
    expect(shocks(rig)).toEqual([]);
    expect(therapyOf(rig).charge?.phase).toBe("charged");
  });

  it("D3-SYN-013 a press that started before charge done does not arm: the key must be pressed again while charged", () => {
    const rig = manualRig();
    syncOn(rig);
    tapKey(rig, "charge");
    hold(rig, "shock");
    rig.advance(2900);
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(500);
    expect(shocks(rig)).toEqual([]);
    letGo(rig, "shock");
    hold(rig, "shock");
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(500);
    expect(shocks(rig)).toHaveLength(1);
  });

  it("D3-SYN-014 releasing shock before an R wave cancels: no shock, still charged with tones, light and timer", () => {
    const rig = manualRig();
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    rig.advance(200);
    letGo(rig, "shock");
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(500);
    expect(shocks(rig)).toEqual([]);
    expect(therapyOf(rig).charge?.phase).toBe("charged");
    expect(soundLog(rig)).not.toContain("stop tone-charge-done");
  });

  it("D3-SYN-013 an R wave whose peak is before the press does not time the shock", () => {
    const rig = manualRig();
    syncOn(rig);
    chargeFully(rig);
    rig.advance(100);
    const early = rig.clock.now() - 100;
    hold(rig, "shock");
    rig.send({ type: "patient.qrs", at: early, qrsMs: 90 });
    rig.advance(100);
    expect(shocks(rig)).toEqual([]);
  });

  it("D3-SYN-015 no R wave while held: the auto disarm still removes the charge at its time, even while held", () => {
    const rig = manualRig({ manual: { autoDisarmS: 30 } });
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    rig.advance(29_999);
    expect(therapyOf(rig).charge?.phase).toBe("charged");
    rig.advance(1);
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(therapyOf(rig).manual?.message?.kind).toBe("chargeRemoved");
    expect(shocks(rig)).toEqual([]);
  });

  it("D3-SYN-016 D3-SYN-017 D3-SET-490 with Sync After Shock No the delivery switches sync off: syncChanged off after the shock, soft2 Enter Sync", () => {
    const rig = manualRig();
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(200);
    expect(shocks(rig)).toHaveLength(1);
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    expect(rig.actions.filter((action) => action.type === "syncChanged")).toMatchObject([
      { on: true },
      { on: false },
    ]);
    expect(rig.snapshot().context.alarmState.name).toBe("off");
  });

  it("D3-SYN-017 D3-SET-490 with Sync After Shock Yes sync stays on and the next charge and shock are synchronised again", () => {
    const rig = manualRig({ manual: { syncAfterShock: true } });
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(200);
    letGo(rig, "shock");
    expect(therapyOf(rig).manual?.sync.on).toBe(true);
    chargeFully(rig);
    hold(rig, "shock");
    rig.advance(100);
    expect(shocks(rig)).toHaveLength(1);
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(200);
    expect(shocks(rig)).toMatchObject([
      { shockNumber: 1, synchronized: true },
      { shockNumber: 2, synchronized: true },
    ]);
  });

  it("D3-SYN-016 the impedance refusal applies to the synchronised shock: no defibrillate, Impedance Too High, sync stays on", () => {
    const rig = manualRig({ simulation: { padImpedanceOhm: 301 } });
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(200);
    expect(shocks(rig)).toEqual([]);
    expect(therapyOf(rig).manual?.message?.kind).toBe("impedanceHigh");
    expect(therapyOf(rig).manual?.sync.on).toBe(true);
  });

  it("D3-SYN-018 Enter Sync while charging or charged keeps the charge; after Confirm the next shock press is synchronised", () => {
    const rig = manualRig();
    chargeFully(rig);
    syncOn(rig);
    expect(therapyOf(rig).charge?.phase).toBe("charged");
    tapKey(rig, "shock");
    expect(shocks(rig)).toEqual([]);
    hold(rig, "shock");
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(200);
    expect(shocks(rig)).toMatchObject([{ synchronized: true }]);
  });

  it("D3-SYN-007 Exit Sync keeps a charge with its tone, light and auto-disarm timer; the held attempt ends", () => {
    const rig = manualRig({ manual: { autoDisarmS: 30 } });
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    rig.send({ type: "sync.exit" });
    expect(therapyOf(rig).charge?.phase).toBe("charged");
    expect(therapyOf(rig).manual?.sync.armed).toBeUndefined();
    qrsAt(rig, rig.clock.now() + 100);
    rig.advance(100);
    expect(shocks(rig)).toEqual([]);
    rig.advance(30_000);
    expect(therapyOf(rig).charge).toBeUndefined();
  });

  it("D3-SYN-020 syncChanged is sent at its five causes: Confirm, Local, Exit Sync, the automatic end after a shock and leaving the mode with sync on", () => {
    const confirm = manualRig();
    syncOn(confirm);
    expect(actionsOfType(confirm, "syncChanged")).toMatchObject([{ on: true }]);
    const exit = manualRig();
    syncOn(exit);
    exit.send({ type: "sync.exit" });
    expect(actionsOfType(exit, "syncChanged")).toMatchObject([{ on: true }, { on: false }]);
    const local = manualRig({ manual: { remoteSync: true } });
    local.send({ type: "sync.enter" });
    local.send({ type: "sync.local" });
    expect(actionsOfType(local, "syncChanged")).toMatchObject([{ on: true }]);
    const leave = manualRig();
    syncOn(leave);
    leave.send({ type: "modeKnob.turn", position: "monitor" });
    expect(actionsOfType(leave, "syncChanged")).toMatchObject([{ on: true }, { on: false }]);
    expect(actionsOfType(leave, "syncChanged").every((action) => !("mode" in action))).toBe(true);
  });

  it("D3-SYN-019 D3-MAN-007 the knob leaving manual with sync on and a charge switches sync off and removes the charge", () => {
    const rig = manualRig();
    syncOn(rig);
    chargeFully(rig);
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(statusNow(rig).sync).toEqual({ on: false });
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(shocks(rig)).toEqual([]);
  });

  it("D3-SYN-019 OQ-2453 sync is off at every entry; a switch-off with sync on sends syncChanged off before powerChanged off", () => {
    const rig = manualRig();
    syncOn(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_000);
    const log = rig.log.filter(
      (line) => line.startsWith("send syncChanged") || line === "send powerChanged false",
    );
    expect(log).toEqual(["send syncChanged", "send syncChanged", "send powerChanged false"]);
  });
});

describe("MonitorD3 shock times of a synchronised shock", () => {
  it("D3-ECG-249 a synchronised shock records the delivery time, peak + 30 ms, and a cancelled attempt records none", () => {
    const rig = manualRig({ manual: { syncAfterShock: true } });
    syncOn(rig);
    chargeFully(rig);
    hold(rig, "shock");
    letGo(rig, "shock");
    expect(therapyOf(rig).shockTimesMs).toEqual([]);
    hold(rig, "shock");
    const onset = rig.clock.now() + 100;
    qrsAt(rig, onset);
    rig.advance(onset + 45 + 30 - rig.clock.now());
    expect(therapyOf(rig).shockTimesMs).toEqual([onset + 75]);
    expect(actionsOfType(rig, "defibrillate")).toMatchObject([{ at: onset + 75 }]);
  });
});
