import { describe, expect, it } from "vitest";

import { createRig } from "./machine-rig.test-support.js";
import {
  chargeFully,
  energyOf,
  manualProfile,
  manualRig,
  selectEnergy,
  soundLog,
  statusNow,
  tapKey,
  therapyOf,
} from "./manual-rig.test-support.js";
import { modeOf } from "./selectors.js";

describe("MonitorD3 entering and leaving Manual Defib mode", () => {
  it("D3-MAN-001 the knob at manual enters Manual Defib mode; the status says mode manual", () => {
    const rig = manualRig({ position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(statusNow(rig).mode).toBe("manual");
    expect(therapyOf(rig).manual).toBeDefined();
  });

  it("D3-MAN-001 switched on from off into manual the device starts in this mode", () => {
    const rig = createRig({ setup: manualProfile() });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(4000);
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(energyOf(rig)).toBe(200);
  });

  it("D3-MAN-001 D3-PWR-070 with the access confirmed the mode is entered after the confirmation, with the default energy", () => {
    const rig = manualRig({ position: "monitor", manual: { therapyAccess: "confirmed" } });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    rig.send({ type: "access.granted", mode: "manual" });
    expect(modeOf(rig.snapshot())).toBe("manual");
    expect(energyOf(rig)).toBe(200);
  });

  it("D3-MAN-001 D3-PWR-070 a cancelled access does not enter Manual Defib mode and starts no therapy", () => {
    const rig = manualRig({ position: "monitor", manual: { therapyAccess: "confirmed" } });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.send({ type: "dialog.close" });
    expect(modeOf(rig.snapshot())).toBe("monitor");
    expect(therapyOf(rig).manual).toBeUndefined();
  });

  it("D3-MAN-003 every entry selects the default energy of the category; an earlier visit's energy is not kept", () => {
    const rig = manualRig({ manual: { defaultEnergyAdu: 300, defaultEnergyPed: 20 } });
    expect(energyOf(rig)).toBe(300);
    selectEnergy(rig, 10);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(energyOf(rig)).toBe(300);
    rig.send({ type: "category.set", category: "pediatric" });
    expect(energyOf(rig)).toBe(20);
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(energyOf(rig)).toBe(20);
  });

  it("D3-MAN-004 every entry starts uncharged and with sync off; the shock counter keeps its mission value", () => {
    const rig = manualRig();
    chargeFully(rig);
    tapKey(rig, "shock");
    rig.send({ type: "sync.enter" });
    rig.send({ type: "sync.confirm" });
    rig.send({ type: "modeKnob.turn", position: "monitor" });
    rig.send({ type: "modeKnob.turn", position: "manual" });
    expect(therapyOf(rig)).toMatchObject({ shocks: 1, charge: undefined });
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
    expect(statusNow(rig)).toMatchObject({ shockCount: 1, sync: { on: false } });
  });

  it("D3-MAN-007 the knob leaving manual while charging removes the charge silently: no defibrillate, no Charge Removed, tone and light stop", () => {
    for (const target of ["monitor", "aed", "pacer"] as const) {
      const rig = manualRig();
      tapKey(rig, "charge");
      rig.advance(1000);
      rig.send({ type: "modeKnob.turn", position: target });
      expect(therapyOf(rig).charge).toBeUndefined();
      expect(therapyOf(rig).manual).toBeUndefined();
      expect(soundLog(rig)).toContain("stop tone-charging");
      expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
      rig.send({ type: "modeKnob.turn", position: "manual" });
      expect(therapyOf(rig).manual?.message).toBeUndefined();
    }
  });

  it("D3-MAN-007 the knob leaving manual while charged stops tone-charge-done; the device that is turned to off starts the switch-off uncharged", () => {
    const rig = manualRig();
    chargeFully(rig);
    rig.send({ type: "modeKnob.turn", position: "off" });
    expect(therapyOf(rig).charge).toBeUndefined();
    expect(soundLog(rig)).toContain("stop tone-charge-done");
    rig.advance(20_000);
    expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
  });

  it("D3-MAN-007 D3-PWR-021 a loss of power while charged removes the charge and starts nothing again", () => {
    const rig = manualRig();
    chargeFully(rig);
    rig.send({ type: "server.setMains", on: false, source: "instructor" });
    rig.send({ type: "server.setBattery", level: "absent", source: "instructor" });
    expect(rig.power()).toBe("noPower");
    expect(therapyOf(rig).charge).toBeUndefined();
    rig.advance(120_000);
    expect(rig.actions.some((action) => action.type === "defibrillate")).toBe(false);
  });

  it("D3-MAN-009 OQ-2452 Manual Defib mode has no CPR soft key and no metronome: a start request does nothing", () => {
    const rig = manualRig();
    rig.send({ type: "metronome.start" });
    rig.advance(5000);
    expect(rig.snapshot().context.metronome.running).toBe(false);
    expect(rig.actions.some((action) => action.type === "cprMetronome")).toBe(false);
    expect(rig.log.some((line) => line === "playMetronome")).toBe(false);
  });

  it("D3-MAN-047 D3-PWR-090 a new mission starts with the shock counter at 0, sync off and nothing charged", () => {
    const rig = manualRig();
    chargeFully(rig);
    tapKey(rig, "shock");
    expect(statusNow(rig).shockCount).toBe(1);
    rig.send({ type: "modeKnob.turn", position: "off" });
    rig.advance(12_000);
    rig.send({ type: "modeKnob.turn", position: "manual" });
    rig.advance(4000);
    expect(statusNow(rig).shockCount).toBe(0);
    expect(therapyOf(rig).manual?.sync.on).toBe(false);
  });
});
