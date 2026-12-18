import { afterEach, describe, expect, it } from "vitest";

import { alarmIdsOf, alarmOf, presentationOf } from "./alarm.test-support.js";
import { createRig } from "./machine-rig.test-support.js";
import { manualProfile, manualRig } from "./manual-rig.test-support.js";

import type { MachineRig } from "./machine-rig.test-support.js";

const rigs: MachineRig[] = [];

afterEach(() => {
  rigs.splice(0).forEach((rig) => {
    rig.stop();
  });
});

/** A running device with the battery slot empty (`No Battery`, class C) and mains on, in a mode, with a cable patient. */
function emptySlot(position: "monitor" | "manual" | "aed" | "pacer"): MachineRig {
  const rig = manualRig({
    position,
    simulation: { battery1: { kind: "absent" }, mains: true },
    patient: { attachments: { pads: true } },
  });
  rigs.push(rig);
  return rig;
}

describe("MonitorD3 alarm time line: modes and sync", () => {
  it("D3-ALM-137 D3-ALM-145 D3-ALM-147 D3-ALM-139 D3-MAN-005 D3-SYN-006 AP08 AL08 the knob to manual gives off with the class C alarm acknowledged by the state; Enter Sync gives normal with it restored", () => {
    const rig = emptySlot("monitor");
    expect(alarmOf(rig, "noBattery")).toMatchObject({ status: "active", audible: true });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(presentationOf(rig).state).toBe("off");
    expect(alarmOf(rig, "noBattery")).toMatchObject({
      status: "acknowledged",
      ackSource: "state",
      audible: false,
      presented: true,
    });
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    expect(presentationOf(rig).state).toBe("normal");
    expect(alarmOf(rig, "noBattery")).toMatchObject({
      status: "active",
      ackMark: false,
      audible: true,
    });
  });

  it("D3-ALM-137 D3-SYN-007 D3-MAN-006 D3-SYN-017 AP08 Exit Sync and the automatic return after a synchronised shock give off", () => {
    const exit = emptySlot("manual");
    exit.send({ type: "sync.enter" });
    exit.send({ type: "sync.confirm" });
    expect(presentationOf(exit).state).toBe("normal");
    exit.send({ type: "sync.exit" });
    expect(presentationOf(exit).state).toBe("off");
    expect(alarmOf(exit, "noBattery")).toMatchObject({
      status: "acknowledged",
      ackSource: "state",
    });
    const automatic = emptySlot("manual");
    automatic.send({ type: "sync.enter" });
    automatic.send({ type: "sync.confirm" });
    automatic.send({ type: "press.charge" });
    automatic.advance(2900);
    automatic.send({ type: "press.shock" });
    automatic.advance(100);
    automatic.send({ type: "patient.qrs", at: automatic.clock.now(), qrsMs: 90 });
    automatic.advance(100);
    expect(presentationOf(automatic).state).toBe("off");
  });

  it("D3-ALM-138 D3-ALM-071 D3-AED-029 AP09 the knob to aed gives aed: no physiological alarm, Pads/Paddles Off not raised, Low Battery audible", () => {
    const rig = manualRig({
      position: "monitor",
      simulation: { battery1: { kind: "charged", chargePercent: 8 }, mains: false },
      patient: { attachments: { pads: false } },
    });
    rigs.push(rig);
    rig.send({ type: "server.setTherapyCable", connected: false, source: "instructor" });
    expect(alarmOf(rig, "lowBattery")).toMatchObject({ presented: true, audible: true });
    rig.send({ type: "modeKnob.turn", position: "aed" });
    expect(presentationOf(rig).state).toBe("aed");
    expect(alarmIdsOf(rig)).not.toContain("padsPaddlesOff");
    expect(
      presentationOf(rig).alarms.filter((entry) => entry.kind === "phys" && entry.presented),
    ).toEqual([]);
    expect(alarmOf(rig, "lowBattery")).toMatchObject({
      presented: true,
      audible: true,
      volume: 10,
    });
    expect(presentationOf(rig).resetOffered).toBe(false);
  });

  it("D3-ALM-141 D3-ALM-147 AP10 the knob to pacer gives normal and restores the class C alarm acknowledged by AED", () => {
    const rig = emptySlot("aed");
    expect(alarmOf(rig, "noBattery")).toMatchObject({ status: "active", audible: false });
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(presentationOf(rig).state).toBe("normal");
    expect(alarmOf(rig, "noBattery")).toMatchObject({ status: "active", audible: true });
  });

  it("D3-ALM-140 AP13 a pause running in Monitor mode continues into Pacer mode and ends at its time", () => {
    const rig = emptySlot("monitor");
    rig.send({ type: "key.alarmPause" });
    const end = rig.clock.now() + 120_000;
    rig.advance(30_000);
    rig.send({ type: "modeKnob.turn", position: "pacer" });
    expect(presentationOf(rig)).toMatchObject({
      state: "paused",
      pause: { running: true, remainingMs: 90_000 },
    });
    rig.advance(90_000);
    expect(rig.clock.now()).toBe(end);
    expect(presentationOf(rig).state).toBe("normal");
    expect(alarmOf(rig, "noBattery")).toMatchObject({ status: "active", audible: true });
  });

  it("D3-ALM-130 D3-PWR-013 the lamp test end follows the mode the device runs: a turn to manual during the lamp test gives off, a turn back gives normal", () => {
    const rig = createRig({ setup: manualProfile() });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2500);
    expect(presentationOf(rig).alarms).toEqual([]);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(1500);
    expect(rig.snapshot().context.alarms.running).toBe(true);
    expect(presentationOf(rig).state).toBe("off");
    const back = createRig({ setup: manualProfile() });
    rigs.push(back);
    back.send({ type: "modeKnob.turn", position: "manual" });
    back.advance(2500);
    back.send({ type: "modeKnob.turn", position: "monitor" });
    back.advance(1500);
    expect(presentationOf(back).state).toBe("normal");
  });

  it("D3-ALM-130 D3-PWR-013 a mode held back by the therapy access is Monitor mode at the lamp test end (normal); the grant after it sets off", () => {
    const rig = createRig({ setup: manualProfile({ manual: { therapyAccess: "confirmed" } }) });
    rigs.push(rig);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.advance(2500);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(1500);
    expect(rig.snapshot().context.mode).toBe("monitor");
    expect(presentationOf(rig).state).toBe("normal");
    rig.send({ type: "access.granted", mode: "manual" });
    expect(presentationOf(rig).state).toBe("off");
    const granted = createRig({ setup: manualProfile({ manual: { therapyAccess: "confirmed" } }) });
    rigs.push(granted);
    granted.send({ type: "modeKnob.turn", position: "monitor" });
    granted.advance(2500);
    granted.send({ type: "modeKnob.turn", position: "manual" });
    granted.send({ type: "access.granted", mode: "manual" });
    granted.advance(1500);
    expect(presentationOf(granted).state).toBe("off");
  });
});
