import { describe, expect, it } from "vitest";

import { chargeFraction, chargeTimeMs, storedEnergyJ } from "./charge.js";
import { messageKeys, send, snapshotOf } from "./harness.test-support.js";
import {
  CHARGE_200_MS,
  energyOf,
  inManual,
  manualMachine,
  tap,
  therapyTones,
} from "./therapy-rig.test-support.js";

describe("charge time", () => {
  it.each([
    [2, 800],
    [20, 1100],
    [100, 2900],
    [200, 5700],
    [300, 8500],
    [360, 10_000],
  ])("L15-MAN-012 charges %i J in %i ms (anchor)", (energyJ, expectedMs) => {
    expect(chargeTimeMs(energyJ, false)).toBe(expectedMs);
  });

  it("L15-MAN-012 interpolates linearly between the anchors", () => {
    expect(chargeTimeMs(11, false)).toBe(Math.round(800 + ((1100 - 800) * 9) / 18));
    expect(chargeTimeMs(150, false)).toBe(Math.round(2900 + ((5700 - 2900) * 50) / 100));
  });

  it("L15-MAN-013 takes 1.3 times as long when both batteries are below the replace level", () => {
    expect(chargeTimeMs(200, true)).toBe(Math.round(5700 * 1.3));
    expect(chargeTimeMs(2, true)).toBe(Math.round(800 * 1.3));
  });

  it("L15-MAN-012 raises the stored energy linearly and reaches the target at the end", () => {
    expect(storedEnergyJ(200, 5700, 0)).toBe(0);
    expect(storedEnergyJ(200, 5700, 2850)).toBe(100);
    expect(storedEnergyJ(200, 5700, 5699)).toBe(199);
    expect(storedEnergyJ(200, 5700, 5700)).toBe(200);
    expect(storedEnergyJ(200, 5700, 9000)).toBe(200);
    expect(chargeFraction(5700, 1425)).toBeCloseTo(0.25);
    expect(chargeFraction(5700, 9000)).toBe(1);
  });
});

describe("charging and charged", () => {
  it("TH073 L15-MAN-010 CHARGE with the cable ok and the pads on starts charging", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
    expect(energyOf(harness)).toBe(200);
    expect(harness.tones).toContain("tone-charging");
  });

  it("TH073 L15-MAN-010 CHARGE in the energy dialog starts charging", () => {
    const harness = manualMachine();
    tap(harness, "energyUp");
    expect(inManual(harness, "energySelect")).toBe(true);
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
  });

  it("TH078 L15-MAN-014 the charge ends after exactly the charge time", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS - 1);
    expect(inManual(harness, "charging")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("TH078 L15-MAN-012 charges the selected energy in the time of that energy", () => {
    const harness = manualMachine();
    tap(harness, "energyDown");
    tap(harness, "energyDown");
    tap(harness, "charge");
    expect(energyOf(harness)).toBe(175);
    const duration = chargeTimeMs(175, false);
    harness.clock.advanceBy(duration - 1);
    expect(inManual(harness, "charging")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("L15-MAN-013 charges 1.3 times as long with both batteries below the replace level", () => {
    const harness = manualMachine();
    send(harness, { type: "server.setBattery", well: 1, level: 4 });
    send(harness, { type: "server.setBattery", well: 2, level: 3 });
    tap(harness, "charge");
    const duration = chargeTimeMs(200, true);
    harness.clock.advanceBy(duration - 1);
    expect(inManual(harness, "charging")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("L15-MAN-013 OQ-286 charges 1.3 times as long on auxiliary power when both batteries are below the replace level", () => {
    const harness = manualMachine();
    send(harness, { type: "server.setBattery", well: 1, level: 4 });
    send(harness, { type: "server.setBattery", well: 2, level: 3 });
    send(harness, { type: "server.setAux", on: true });
    tap(harness, "charge");
    harness.clock.advanceBy(chargeTimeMs(200, true) - 1);
    expect(inManual(harness, "charging")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("L15-MAN-013 charges in the normal time when one battery is adequate", () => {
    const harness = manualMachine();
    send(harness, { type: "server.setBattery", well: 1, level: 4 });
    send(harness, { type: "server.setBattery", well: 2, level: 80 });
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("TH078 L15-SND-001 the charging tone plays while charging and stops when the charge is complete", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    expect(therapyTones(harness)).toEqual(["tone-charging"]);
    expect(harness.stoppedTones).toEqual([]);
    harness.clock.advanceBy(CHARGE_200_MS);
    expect(harness.stoppedTones).toEqual(["tone-charging"]);
  });

  it("TH078 L15-SND-010 the charged tone starts when the charge is complete", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS - 1);
    expect(harness.tones).not.toContain("tone-charged");
    harness.clock.advanceBy(1);
    expect(therapyTones(harness)).toEqual(["tone-charging", "tone-charged"]);
  });

  it("TH073 L15-MAN-028 no voice prompt plays during the charge", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS);
    expect(harness.voices).toEqual([]);
  });

  it("TH080 L15-MAN-019 the charge stays for 60 s and is disarmed at exactly 60 s", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS);
    harness.clock.advanceBy(59_999);
    expect(inManual(harness, "charged")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "disarming")).toBe(true);
  });

  it("TH095 L15-MAN-015 CHARGE is ignored while charging", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(2000);
    tap(harness, "charge");
    expect(inManual(harness, "charging")).toBe(true);
    harness.clock.advanceBy(CHARGE_200_MS - 2000 - 1);
    expect(inManual(harness, "charging")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("TH095 L15-MAN-015 CHARGE is ignored while charged and keeps the 60 s timer", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS + 30_000);
    tap(harness, "charge");
    expect(inManual(harness, "charged")).toBe(true);
    harness.clock.advanceBy(29_999);
    expect(inManual(harness, "charged")).toBe(true);
    harness.clock.advanceBy(1);
    expect(inManual(harness, "disarming")).toBe(true);
  });

  it("L15-MAN-014 the dial does nothing while charged except pressing it", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS);
    send(harness, { type: "dial.rotate", delta: 1 });
    send(harness, { type: "dial.rotate", delta: -1 });
    expect(energyOf(harness)).toBe(200);
    expect(snapshotOf(harness).context.outline).toBeUndefined();
    expect(inManual(harness, "charged")).toBe(true);
  });

  it("X16 OQ-138 a menu opened over a charged panel leaves the charge as it is", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS);
    tap(harness, "options");
    expect(snapshotOf(harness).context.menu).toBeDefined();
    expect(inManual(harness, "charged")).toBe(true);
    expect(messageKeys(harness)).not.toContain("disarming");
  });

  it("X16 OQ-138 a menu opened while charging does not restart the charge", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(2000);
    tap(harness, "options");
    harness.clock.advanceBy(CHARGE_200_MS - 2000);
    expect(inManual(harness, "charged")).toBe(true);
  });
});
