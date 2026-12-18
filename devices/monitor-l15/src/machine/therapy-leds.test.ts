import { describe, expect, it } from "vitest";

import { snapshotOf } from "./harness.test-support.js";
import { deriveLeds, ledOf } from "./leds.js";
import { CHARGE_200_MS, chargeUp, manualMachine, tap } from "./therapy-rig.test-support.js";

import type { Harness } from "./harness.test-support.js";

/** Whether the SHOCK LED is lit now. */
function shockLit(harness: Harness): boolean {
  return ledOf(deriveLeds(snapshotOf(harness), harness.clock.now()), "shock").lit;
}

describe("SHOCK LED", () => {
  it("L15-CTL-081 is off while the device charges", () => {
    const harness = manualMachine();
    tap(harness, "charge");
    harness.clock.advanceBy(CHARGE_200_MS - 1);
    expect(shockLit(harness)).toBe(false);
  });

  it("L15-CTL-004 L15-CTL-081 L15-MAN-014 flashes 0.57 s on and 0.47 s off from the moment the charge is complete", () => {
    const harness = manualMachine();
    chargeUp(harness);
    expect(shockLit(harness)).toBe(true);
    harness.clock.advanceBy(569);
    expect(shockLit(harness)).toBe(true);
    harness.clock.advanceBy(1);
    expect(shockLit(harness)).toBe(false);
    harness.clock.advanceBy(469);
    expect(shockLit(harness)).toBe(false);
    harness.clock.advanceBy(1);
    expect(shockLit(harness)).toBe(true);
  });

  it("TH080 L15-CTL-081 goes off when the charge is disarmed", () => {
    const harness = manualMachine();
    chargeUp(harness);
    harness.clock.advanceBy(100);
    tap(harness, "energyUp");
    expect(shockLit(harness)).toBe(false);
  });

  it("TH088 L15-CTL-081 goes off at the shock", () => {
    const harness = manualMachine();
    chargeUp(harness);
    tap(harness, "shock");
    expect(shockLit(harness)).toBe(false);
    harness.clock.advanceBy(5000);
    expect(shockLit(harness)).toBe(false);
  });

  it("TH088 L15-CTL-081 starts its flash with the on phase for each new charge", () => {
    const harness = manualMachine();
    chargeUp(harness);
    harness.clock.advanceBy(700);
    tap(harness, "shock");
    harness.clock.advanceBy(3000);
    chargeUp(harness);
    expect(shockLit(harness)).toBe(true);
  });
});
