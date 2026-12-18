import { describe, expect, it } from "vitest";

import { EcgPathologySchema } from "@openresus/protocol";
import { sampleEcg } from "@openresus/waveforms";

import { patientWith } from "../patient.test-support.js";
import { ECG_RATE_HZ } from "./channel-geometry.js";
import { createEcgSampler } from "./channel-samplers.js";
import { ecgSampleInputOf } from "./ecg-sample-input.js";

import type { SamplerSources } from "./channel-samplers.js";

const PATHOLOGY = EcgPathologySchema.parse({
  preset: "stemiAnteroseptal",
  stMm: 3.5,
  stage: "acute",
  sinceMs: 14_000,
  previous: { preset: "none", stMm: null, stage: null },
});

describe("ECG input of the channels", () => {
  it("carries the pathology of the snapshot with the rhythm, the lead, the window and the overlays", () => {
    const patient = { ...patientWith(), ecgPathology: PATHOLOGY };
    const overlays = { motion: { intensity: 0.5 } };

    const input = ecgSampleInputOf(patient, overlays, "V2", 30_000, 500);

    expect(input.pathology).toEqual(PATHOLOGY);
    expect(input).toEqual({
      rhythm: patient.rhythm,
      pathology: PATHOLOGY,
      lead: "V2",
      t0Ms: 30_000,
      count: 500,
      sampleRateHz: ECG_RATE_HZ,
      overlays,
    });
  });

  it("carries the pathology of a patient without one: none, since the start of the session", () => {
    const input = ecgSampleInputOf(patientWith(), {}, "II", 0, 10);

    expect(input.pathology).toEqual(patientWith().ecgPathology);
    expect(input.pathology?.preset).toBe("none");
  });

  it("gives the engine a pathology it accepts: the sampler draws the trace, not the zero line of a refused query", () => {
    const patient = { ...patientWith(), ecgPathology: PATHOLOGY };
    const sources: SamplerSources = {
      patient: () => patient,
      mainsHz: () => 50,
      shockTimesMs: () => [],
      pacing: () => undefined,
    };

    const drawn = createEcgSampler(sources, () => ({ lead: "II", factor: 1 }), 0)(30_000, 500);

    expect(Math.max(...drawn)).toBeGreaterThan(0.3);
    expect(drawn).toEqual(
      Array.from(sampleEcg(ecgSampleInputOf(patient, {}, "II", 30_000, 500)), (value) => value),
    );
  });
});
