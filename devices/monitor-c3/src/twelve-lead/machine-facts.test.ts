import { describe, expect, it } from "vitest";

import { ECG12_PATIENT, click, ecg12Rig, snapshotOf } from "../machine/ecg12-rig.test-support.js";
import { runningRig } from "../machine/pacer-rig.test-support.js";
import { machineFactsOf } from "./machine-facts.js";

describe("C3-L12-018 what the history reads from the machine", () => {
  it("C3-L12-018 a device without a pulse has no pulses and no refractory period", () => {
    const harness = ecg12Rig(ECG12_PATIENT);

    expect(machineFactsOf(snapshotOf(harness).context)).toEqual({
      pulses: [],
      refractoryMs: undefined,
      shockTimesMs: [],
    });
  });

  it("C3-L12-018 C3-PAC-038 the pulses of the pacer with their capture and the refractory period of its overlay", () => {
    const harness = runningRig();
    harness.clock.advanceBy(3000);
    click(harness, "monitor");

    const facts = machineFactsOf(snapshotOf(harness).context);
    const { context } = snapshotOf(harness);

    expect(facts.pulses).toBe(context.pacer.pulses);
    expect(facts.pulses.length).toBeGreaterThan(1);
    expect(facts.refractoryMs).toBe(context.pacer.overlay?.refractoryMs);
    expect(facts.refractoryMs).toBeGreaterThan(0);
  });
});

describe("C3-ECG-036 the shocks the history reads from the machine", () => {
  it("C3-ECG-036 C3-L12-018 the shock times of the therapy state are the facts, the same list", () => {
    const harness = ecg12Rig(ECG12_PATIENT);
    const { context } = snapshotOf(harness);

    expect(machineFactsOf(context).shockTimesMs).toBe(context.therapy.shockTimesMs);
  });
});
