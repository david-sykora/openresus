import { describe, expect, it } from "vitest";

import type { MonitorC3SetupProfile } from "@openresus/protocol";

import { MANUAL_ENERGIES_J, firstEnergyOf, stepEnergy } from "../therapy/energy-list.js";
import { click, dialPress, profileWith, rotate, snapshotOf } from "./harness.test-support.js";
import {
  idleRig,
  instructionOf,
  labelsOf,
  logTexts,
  therapyOf,
} from "./manual-rig.test-support.js";

function withEnergy(
  autoEnergyManualAdultJ: MonitorC3SetupProfile["defib"]["autoEnergyManualAdultJ"],
): MonitorC3SetupProfile {
  const base = profileWith({});
  return { ...base, defib: { ...base.defib, autoEnergyManualAdultJ } };
}

describe("the energy list", () => {
  it("C3-MAN-017 offers 2, 3, 4, 5, 10, 15 to 200 J in steps of 5, 43 levels, at most 200 J", () => {
    expect(MANUAL_ENERGIES_J).toHaveLength(43);
    expect(MANUAL_ENERGIES_J.slice(0, 6)).toEqual([2, 3, 4, 5, 10, 15]);
    expect(MANUAL_ENERGIES_J.at(-1)).toBe(200);
    expect(MANUAL_ENERGIES_J.at(-2)).toBe(195);
  });

  it("C3-MAN-021 C3-MAN-017 steps one level and stops at 2 J and 200 J without wrap (OQ-684)", () => {
    expect(stepEnergy(5, 1)).toBe(10);
    expect(stepEnergy(10, -1)).toBe(5);
    expect(stepEnergy(2, -1)).toBeUndefined();
    expect(stepEnergy(200, 1)).toBeUndefined();
    expect(stepEnergy(2, 1)).toBe(3);
    expect(stepEnergy(200, -1)).toBe(195);
  });

  it("C3-MAN-018 OQ-688 the softkeys offer 100 and 200 J, as with adult pads", () => {
    expect(labelsOf(idleRig())).toEqual([
      "metronome",
      "sync",
      "100",
      "200",
      "-",
      "connect",
      "contCpr",
    ]);
  });
});

describe("the energy at the first entry", () => {
  it("C3-MAN-020 C3-SET-080 starts with the Auto energy man. of the setup, 200 J in the factory profile", () => {
    expect(therapyOf(idleRig()).energyJ).toBe(200);
    expect(therapyOf(idleRig(undefined, { setup: withEnergy(150) })).energyJ).toBe(150);
  });

  it("C3-MAN-020 C3-SET-080 OQ-687 starts with 2 J when Auto energy man. is Off", () => {
    expect(firstEnergyOf(withEnergy("off"))).toBe(2);
    expect(therapyOf(idleRig(undefined, { setup: withEnergy("off") })).energyJ).toBe(2);
  });

  it("C3-MAN-020 C3-PWR-071 keeps an energy selected later for every further entry of the mission", () => {
    const harness = idleRig(undefined, { setup: withEnergy(150) });
    rotate(harness, -1, 2);
    click(harness, "monitor");
    click(harness, "aed");
    click(harness, "manual");
    harness.clock.advanceBy(1500);
    expect(therapyOf(harness).energyJ).toBe(140);
  });
});

describe("selecting the energy with the jog dial", () => {
  it("C3-MAN-021 MA06 assigns the jog dial to the energy at the entry: a detent steps one level, clockwise higher", () => {
    const harness = idleRig(undefined, { setup: withEnergy(100) });
    expect(therapyOf(harness).jogOnEnergy).toBe(true);
    rotate(harness, 1);
    expect(therapyOf(harness).energyJ).toBe(105);
    rotate(harness, -1, 3);
    expect(therapyOf(harness).energyJ).toBe(90);
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-MAN-021 MA07 OQ-684 stops at 200 J and at 2 J, the box does not change and nothing is logged", () => {
    const harness = idleRig();
    rotate(harness, 1, 3);
    expect(therapyOf(harness).energyJ).toBe(200);
    expect(logTexts(harness).filter((text) => text.startsWith("Energy"))).toEqual([]);
    rotate(harness, -1, 50);
    expect(therapyOf(harness).energyJ).toBe(2);
    rotate(harness, -1);
    expect(therapyOf(harness).energyJ).toBe(2);
  });

  it("C3-MAN-021 steps the list one level at a time: 200, 195, 190, 185, then 180", () => {
    const harness = idleRig();
    const seen: (number | undefined)[] = [];
    for (let detent = 0; detent < 4; detent += 1) {
      rotate(harness, -1);
      seen.push(therapyOf(harness).energyJ);
    }
    expect(seen).toEqual([195, 190, 185, 180]);
  });

  it("C3-MAN-025 OQ-696 OQ-786 MA06 logs Energy selection <n> J once per detent and once per softkey press", () => {
    const harness = idleRig();
    rotate(harness, -1, 2);
    click(harness, "soft3");
    click(harness, "soft4");
    expect(logTexts(harness).filter((text) => text.startsWith("Energy"))).toEqual([
      "Energy selection 195 J",
      "Energy selection 190 J",
      "Energy selection 100 J",
      "Energy selection 200 J",
    ]);
  });

  it("C3-MAN-022 MA08 a jog press confirms the energy: box plain, symbol removed; afterwards rotation highlights fields", () => {
    const harness = idleRig();
    expect(instructionOf(harness)?.jog).toBe(true);
    dialPress(harness);
    expect(therapyOf(harness).jogOnEnergy).toBe(false);
    expect(instructionOf(harness)).toEqual({ text: "selectChargeEnergy", jog: false });
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    expect(therapyOf(harness).energyJ).toBe(200);
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
  });

  it("C3-MAN-022 C3-CTL-038 a press with no field highlighted has no effect after the confirmation", () => {
    const harness = idleRig();
    dialPress(harness);
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    expect(therapyOf(harness).jogOnEnergy).toBe(false);
  });

  it("C3-MAN-022 the energy can then only be changed with 100 and 200 or after the Manual key", () => {
    const harness = idleRig();
    dialPress(harness);
    rotate(harness, 1, 4);
    expect(therapyOf(harness).energyJ).toBe(200);
  });
});

describe("assigning the jog dial to the energy again", () => {
  it("C3-MAN-023 MA09 the Manual key assigns the jog dial again, removes a field highlight and closes a field menu; the energy is unchanged", () => {
    const harness = idleRig();
    dialPress(harness);
    rotate(harness, 1);
    dialPress(harness);
    expect(snapshotOf(harness).context.ui.menu).toBeDefined();
    click(harness, "manual");
    expect(snapshotOf(harness).context.ui.menu).toBeUndefined();
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
    expect(therapyOf(harness)).toMatchObject({ jogOnEnergy: true, energyJ: 200 });
  });

  it("C3-MAN-023 the Manual key with the jog dial on the energy has no effect", () => {
    const harness = idleRig();
    click(harness, "manual");
    expect(therapyOf(harness)).toMatchObject({ jogOnEnergy: true, energyJ: 200, phase: "idle" });
  });

  it("C3-MAN-019 C3-MAN-024 OQ-685 MA10 100 and 200 set the energy at once and assign the jog dial to it again", () => {
    const harness = idleRig();
    dialPress(harness);
    click(harness, "soft3");
    expect(therapyOf(harness)).toMatchObject({ energyJ: 100, jogOnEnergy: true });
    dialPress(harness);
    click(harness, "soft4");
    expect(therapyOf(harness)).toMatchObject({ energyJ: 200, jogOnEnergy: true });
  });

  it("C3-MAN-026 OQ-685 Charge and the shock do not change the jog assignment", () => {
    const harness = idleRig();
    dialPress(harness);
    click(harness, "charge");
    expect(therapyOf(harness)).toMatchObject({ phase: "charging", jogOnEnergy: false });
    expect(instructionOf(harness)).toEqual({ text: "charging", jog: false });
  });
});

describe("the energy while a charge is held", () => {
  it("C3-MAN-027 MA15 OQ-686 100 and 200 discharge as Cancel, set the new energy and do not recharge", () => {
    const harness = idleRig();
    click(harness, "charge");
    harness.clock.advanceBy(1000);
    click(harness, "soft3");
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", energyJ: 100, charge: undefined });
    harness.clock.advanceBy(30_000);
    expect(therapyOf(harness).phase).toBe("idle");
  });

  it("C3-MAN-027 MA16 OQ-686 a detent with the jog dial assigned while charging discharges and steps one level", () => {
    const harness = idleRig();
    click(harness, "charge");
    harness.clock.advanceBy(500);
    rotate(harness, -1);
    expect(therapyOf(harness)).toMatchObject({ phase: "idle", energyJ: 195, jogOnEnergy: true });
  });

  it("C3-MAN-027 MA16 a detent at the end of the list while charging changes nothing and the charge goes on", () => {
    const harness = idleRig();
    click(harness, "charge");
    rotate(harness, 1);
    expect(therapyOf(harness)).toMatchObject({ phase: "charging", energyJ: 200 });
  });

  it("C3-MAN-027 MA39 in the ready state a detent has no effect on the energy and the charge stays", () => {
    const harness = idleRig();
    click(harness, "charge");
    harness.clock.advanceBy(5300);
    expect(therapyOf(harness).phase).toBe("ready");
    rotate(harness, -1, 3);
    expect(therapyOf(harness)).toMatchObject({ phase: "ready", energyJ: 200 });
    expect(snapshotOf(harness).context.ui.highlight).toBeUndefined();
  });

  it("C3-MAN-022 MA08 a jog press while charging with the jog dial assigned confirms the energy; the charge goes on", () => {
    const harness = idleRig();
    click(harness, "charge");
    dialPress(harness);
    expect(therapyOf(harness)).toMatchObject({ phase: "charging", jogOnEnergy: false });
  });

  it("C3-MAN-027 with the jog dial confirmed a detent while charging highlights a field and the charge goes on", () => {
    const harness = idleRig();
    dialPress(harness);
    click(harness, "charge");
    rotate(harness, 1);
    expect(snapshotOf(harness).context.ui.highlight).toBe("curve1");
    expect(therapyOf(harness)).toMatchObject({ phase: "charging", energyJ: 200 });
  });
});
