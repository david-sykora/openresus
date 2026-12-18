import { describe, expect, it } from "vitest";

import { factoryProfile } from "../setup-profile.js";
import { ENERGY_LEVELS, protocolEnergy, stepEnergy } from "./energy.js";
import {
  holdOnToPowerOff,
  powerOn,
  profileWith,
  send,
  snapshotOf,
} from "./harness.test-support.js";
import { energyOf, inManual, manualMachine, tap } from "./therapy-rig.test-support.js";

import type { SetupProfile } from "../setup-profile.js";

const MENU_TIMEOUT_MS = 30_000;

const PROTOCOL_PROFILE: SetupProfile = {
  ...factoryProfile,
  manual: { ...factoryProfile.manual, energyProtocolJ: [100, 150, 200] },
};

describe("Manual energy list", () => {
  it("L15-MAN-001 lists the 25 selectable energies from 2 J to 360 J", () => {
    expect(ENERGY_LEVELS).toEqual([
      2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 20, 30, 50, 70, 100, 125, 150, 175, 200, 225, 250, 275, 300,
      325, 360,
    ]);
  });

  it("L15-MAN-003 steps one level up or down and stops at the ends without wrap", () => {
    expect(stepEnergy(200, 1)).toBe(225);
    expect(stepEnergy(200, -1)).toBe(175);
    expect(stepEnergy(10, 1)).toBe(15);
    expect(stepEnergy(360, 1)).toBe(360);
    expect(stepEnergy(2, -1)).toBe(2);
  });

  it("L15-MAN-003 steps an energy that is not on the list to the next level in that direction", () => {
    expect(stepEnergy(12, 1)).toBe(15);
    expect(stepEnergy(12, -1)).toBe(10);
  });

  it("L15-MAN-002 takes the protocol entry for the number of shocks and the last entry after that", () => {
    expect(protocolEnergy(null, 0)).toBeUndefined();
    expect(protocolEnergy([100, 150, 200], 0)).toBe(100);
    expect(protocolEnergy([100, 150, 200], 2)).toBe(200);
    expect(protocolEnergy([100, 150, 200], 7)).toBe(200);
  });
});

describe("TH001 start in Manual mode", () => {
  it("TH001 L15-MAN-002 starts in manual.idle with the pads default energy of the profile", () => {
    const harness = manualMachine();
    expect(inManual(harness, "idle")).toBe(true);
    expect(snapshotOf(harness).context.mode).toBe("manual");
    expect(energyOf(harness)).toBe(200);
  });

  it("TH001 L15-MAN-002 takes the pads default energy that the profile gives", () => {
    const harness = manualMachine({}, { setup: profileWith({ padsDefaultEnergyJ: 150 }) });
    expect(energyOf(harness)).toBe(150);
  });

  it("TH001 L15-MAN-002 follows an active energy protocol by shock number", () => {
    const harness = manualMachine({}, { setup: PROTOCOL_PROFILE });
    expect(energyOf(harness)).toBe(100);
  });

  it("TH001 L15-PWR-004 keeps the energy that a power on within 30 s restores", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    tap(harness, "energyUp");
    tap(harness, "energyUp");
    expect(energyOf(harness)).toBe(250);
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(29_000);
    powerOn(harness);
    expect(energyOf(harness)).toBe(250);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH001 L15-MAN-002 L15-PWR-004 OQ-287 the protocol entry wins over the energy a power on restores", () => {
    const harness = manualMachine({}, { setup: PROTOCOL_PROFILE });
    tap(harness, "energyUp");
    tap(harness, "energyUp");
    expect(energyOf(harness)).toBe(125);
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(29_000);
    powerOn(harness);
    expect(energyOf(harness)).toBe(100);
  });

  it("TH001 L15-PWR-005 returns to the pads default energy after 30 s off", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    tap(harness, "energyUp");
    holdOnToPowerOff(harness);
    harness.clock.advanceBy(30_000);
    powerOn(harness);
    expect(energyOf(harness)).toBe(200);
  });
});

describe("energy dialog", () => {
  it("TH070 L15-MAN-004 opens the energy dialog with the current energy for either arrow without stepping it", () => {
    const up = manualMachine();
    tap(up, "energyUp");
    expect(inManual(up, "energySelect")).toBe(true);
    expect(energyOf(up)).toBe(200);
    const down = manualMachine();
    tap(down, "energyDown");
    expect(inManual(down, "energySelect")).toBe(true);
    expect(energyOf(down)).toBe(200);
  });

  it("TH071 L15-MAN-003 steps one level for every arrow press, up is higher", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    tap(harness, "energyUp");
    expect(energyOf(harness)).toBe(225);
    tap(harness, "energyDown");
    tap(harness, "energyDown");
    tap(harness, "energyDown");
    expect(energyOf(harness)).toBe(150);
    expect(inManual(harness, "energySelect")).toBe(true);
  });

  it("TH071 L15-MAN-003 steps one level for every detent of the speed dial, clockwise is higher", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(energyOf(harness)).toBe(250);
    send(harness, { type: "dial.rotate", delta: -1 });
    expect(energyOf(harness)).toBe(225);
  });

  it("TH071 L15-MAN-003 stops at both ends of the list", () => {
    const top = manualMachine({}, { setup: profileWith({ padsDefaultEnergyJ: 360 }) });
    tap(top, "energyUp");
    tap(top, "energyUp");
    expect(energyOf(top)).toBe(360);
    const bottom = manualMachine({}, { setup: profileWith({ padsDefaultEnergyJ: 2 }) });
    tap(bottom, "energyDown");
    send(bottom, { type: "dial.rotate", delta: -1 });
    expect(energyOf(bottom)).toBe(2);
  });

  it("TH071 L15-MAN-006 OQ-284 restarts the timeout with every input, also at the end of the list", () => {
    const harness = manualMachine({}, { setup: profileWith({ padsDefaultEnergyJ: 360 }) });
    tap(harness, "energyUp");
    harness.clock.advanceBy(MENU_TIMEOUT_MS - 1);
    tap(harness, "energyUp");
    harness.clock.advanceBy(MENU_TIMEOUT_MS - 1);
    expect(inManual(harness, "energySelect")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH072 L15-MAN-006 closes the dialog on a press of the speed dial and keeps the energy", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    tap(harness, "energyUp");
    send(harness, { type: "dial.press" });
    expect(inManual(harness, "idle")).toBe(true);
    expect(energyOf(harness)).toBe(225);
    expect(snapshotOf(harness).context.menu).toBeUndefined();
  });

  it("TH072 L15-MAN-006 closes the dialog on HOME SCREEN", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    tap(harness, "home");
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH072 L15-MAN-006 closes the dialog after the menu timeout without input, not 1 ms earlier", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    harness.clock.advanceBy(MENU_TIMEOUT_MS - 1);
    expect(inManual(harness, "energySelect")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("TH072 L15-MAN-006 follows the menu timeout of the setup profile", () => {
    const harness = manualMachine({}, { setup: profileWith({ menuTimeoutS: 5 }) });
    tap(harness, "energyUp");
    harness.clock.advanceBy(4999);
    expect(inManual(harness, "energySelect")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("L15-MAN-003 the speed dial steps the energy and does not move the outline while the dialog is open", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(snapshotOf(harness).context.outline).toBeUndefined();
    send(harness, { type: "dial.press" });
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(snapshotOf(harness).context.outline).toBe("channel1");
  });

  it("TH070 L15-MAN-004 does nothing with the speed dial in manual.idle but move the outline", () => {
    const harness = manualMachine();
    send(harness, { type: "dial.rotate", delta: 1 });
    expect(energyOf(harness)).toBe(200);
    expect(snapshotOf(harness).context.outline).toBe("channel1");
    expect(inManual(harness, "idle")).toBe(true);
  });

  it("L15-MAN-004 makes no sound and no voice when the dialog opens", () => {
    const harness = manualMachine();
    const tones = harness.tones.length;
    tap(harness, "energyUp");
    expect(harness.tones).toHaveLength(tones);
    expect(harness.voices).toEqual([]);
  });

  it("X16 L15-MAN-004 L15-MAN-005 L15-MAN-006 ENERGY SELECT closes an open menu and opens the energy dialog", () => {
    const harness = manualMachine();
    tap(harness, "options");
    expect(snapshotOf(harness).context.menu).toBeDefined();
    tap(harness, "energyUp");
    expect(snapshotOf(harness).context.menu).toBeUndefined();
    expect(inManual(harness, "energySelect")).toBe(true);
  });
});
