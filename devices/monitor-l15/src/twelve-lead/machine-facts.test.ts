import { describe, expect, it } from "vitest";

import { BOOT_MS, powerOn, startMachine, snapshotOf } from "../machine/harness.test-support.js";
import { pacingOverlayOf } from "../machine/index.js";
import { factoryProfile } from "../setup-profile.js";
import { machineFactsOf } from "./machine-facts.js";

describe("machineFactsOf", () => {
  it("L15-L12-015 reads the mains frequency of the setup profile in force", () => {
    const harness = startMachine();
    expect(machineFactsOf(snapshotOf(harness).context).mainsHz).toBe(
      factoryProfile.general.lineFilterHz,
    );
  });

  it("L15-L12-015 reads no pulse and no shock from a device that has done nothing", () => {
    const harness = startMachine();
    powerOn(harness);
    harness.clock.advanceBy(BOOT_MS);
    const facts = machineFactsOf(snapshotOf(harness).context);
    expect(facts.pulses).toEqual([]);
    expect(facts.shockTimesMs).toEqual([]);
  });

  it("L15-L12-015 gives the refractory period the pacing overlay of the live samplers uses", () => {
    const harness = startMachine();
    const { context } = snapshotOf(harness);
    const pulse = { atMs: context.clock.now() - 1, captured: true };
    const withPulse = { ...context, pacer: { ...context.pacer, pulses: [pulse] } };
    expect(machineFactsOf(withPulse).refractoryMs).toBe(pacingOverlayOf(withPulse)?.refractoryMs);
    expect(machineFactsOf(withPulse).pulses).toEqual([pulse]);
  });
});
