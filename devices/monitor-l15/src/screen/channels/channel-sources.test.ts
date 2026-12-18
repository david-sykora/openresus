import { describe, expect, it } from "vitest";

import { snapshotOf, startMachine } from "../../machine/harness.test-support.js";
import { patientWith } from "../patient.test-support.js";
import { createChannelSources } from "./channel-sources.js";

describe("createChannelSources", () => {
  it("hands the samplers the patient now, not a recorded history", () => {
    const harness = startMachine();
    let patient = patientWith();
    const sources = createChannelSources(
      () => snapshotOf(harness),
      () => patient,
    );
    expect(sources.patient()).toBe(patient);
    patient = patientWith({ flags: { motion: true } });
    expect(sources.patient()?.flags.motion).toBe(true);
  });

  it("reads the mains frequency, the shocks and the pacing from the machine snapshot of the moment", () => {
    const harness = startMachine();
    const sources = createChannelSources(
      () => snapshotOf(harness),
      () => undefined,
    );
    expect(sources.mainsHz()).toBe(snapshotOf(harness).context.setup.general.lineFilterHz);
    expect(sources.shockTimesMs()).toBe(snapshotOf(harness).context.therapy.shockTimesMs);
    expect(sources.pacing()).toBeUndefined();
    expect(sources.paceMarkersMs()).toEqual([]);
  });
});
