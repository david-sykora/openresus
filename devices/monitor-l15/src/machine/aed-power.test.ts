import { describe, expect, it } from "vitest";

import { aedMachineInRhythm, forgetEffects, inAed, pressAnalyze } from "./aed-rig.test-support.js";
import { chargeTimeMs } from "./charge.js";
import { BOOT_MS, holdOnToPowerOff, snapshotOf, tapOn } from "./harness.test-support.js";
import { tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** Runs two shocks of ventricular fibrillation: 200 J and 300 J; the device ends in the CPR interval. */
function afterTwoShocks(): Harness {
  const harness = aedMachineInRhythm("vf");
  for (const energyJ of [200, 300]) {
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + chargeTimeMs(energyJ, false) + 1000);
    tap(harness, "shock");
    harness.clock.advanceBy(2500 + 400);
    harness.clock.advanceBy(160_000);
  }
  return harness;
}

function offFor(harness: Harness, seconds: number): void {
  holdOnToPowerOff(harness);
  harness.clock.advanceBy(seconds * 1000);
  tapOn(harness);
  harness.clock.advanceBy(BOOT_MS);
}

describe("the AED protocol over a power cycle", () => {
  it("L15-AED-033 L15-AED-031 the level and the shock counter stay after less than 30 s off", () => {
    const harness = afterTwoShocks();
    expect(snapshotOf(harness).context.shockCount).toBe(2);
    expect(snapshotOf(harness).context.aedLevel).toBe(1);
    offFor(harness, 10);
    expect(snapshotOf(harness).context.shockCount).toBe(2);
    expect(snapshotOf(harness).context.aedLevel).toBe(1);
    expect(snapshotOf(harness).context.afterShock).toBe(true);
  });

  it("L15-AED-033 L15-AED-031 the level and the shock counter reset after 30 s off or more", () => {
    const harness = afterTwoShocks();
    offFor(harness, 31);
    expect(snapshotOf(harness).context.shockCount).toBe(0);
    expect(snapshotOf(harness).context.aedLevel).toBe(0);
    expect(snapshotOf(harness).context.afterShock).toBe(false);
    expect(inAed(harness, "pushAnalyze")).toBe(true);
  });

  it("L15-AED-032 after a power cycle within 30 s the next shock of a shockable analysis is the next level", () => {
    const harness = afterTwoShocks();
    offFor(harness, 5);
    forgetEffects(harness);
    pressAnalyze(harness);
    harness.clock.advanceBy(5400);
    expect(snapshotOf(harness).context.therapy.chargeTargetJ).toBe(360);
  });

  it("TOP11 L15-AED-019 holding ON while charged removes the charge and stops the tone", () => {
    const harness = aedMachineInRhythm("vf");
    pressAnalyze(harness);
    harness.clock.advanceBy(5400 + 5700 + 1000);
    expect(inAed(harness, "charged")).toBe(true);
    holdOnToPowerOff(harness);
    expect(snapshotOf(harness).value).toBe("off");
    expect(harness.stoppedTones).toContain("tone-charged");
  });
});
