import { describe, expect, it } from "vitest";

import { DEFAULT_ECG_PATHOLOGY_STAGE, EcgPathologySchema } from "@openresus/protocol";
import { ECG_SAMPLE_RATE_HZ, createBeatSchedule, sampleEcg } from "@openresus/waveforms";

import { freshChannels, monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { curveEcgInputOf } from "./curve-ecg-input.js";
import { createEcgSampler } from "./curve-samplers.js";
import { curveViewsOf } from "./curve-view.js";

import type { CurveView } from "./curve-view.js";

const PATHOLOGY = EcgPathologySchema.parse({
  preset: "stemiInferiorRca",
  stMm: 2,
  stage: "evolved",
  sinceMs: 13_000,
  previous: { preset: "none", stMm: null, stage: null },
});

function ecgView(): CurveView {
  const view = curveViewsOf("monitoring", freshChannels()).at(0);
  if (view === undefined) {
    throw new Error("No curve");
  }
  return { ...view, trace: "trace", lead: { lead: "II", inverted: false } };
}

describe("ECG input of the curves", () => {
  it("carries the pathology of the snapshot with the rhythm, the lead, the window and the overlays", () => {
    const snapshot = { ...monitoredPatient(), ecgPathology: PATHOLOGY };
    const overlays = { motion: { intensity: 0.5 } };

    const input = curveEcgInputOf(
      snapshot,
      "III",
      { t0Ms: 5000, count: 250, sampleRateHz: ECG_SAMPLE_RATE_HZ },
      overlays,
    );

    expect(input.pathology).toEqual(PATHOLOGY);
    expect(input).toEqual({
      rhythm: snapshot.rhythm,
      pathology: PATHOLOGY,
      lead: "III",
      t0Ms: 5000,
      count: 250,
      sampleRateHz: ECG_SAMPLE_RATE_HZ,
      overlays,
    });
  });

  it("carries the pathology of a patient without one: none", () => {
    const input = curveEcgInputOf(
      monitoredPatient(),
      "II",
      { t0Ms: 0, count: 10, sampleRateHz: 250 },
      {},
    );

    expect(input.pathology?.preset).toBe("none");
  });

  it("gives the engine a pathology it accepts: the sampler draws the trace, not the zero line of a refused query", () => {
    const snapshot = { ...monitoredPatient(), ecgPathology: PATHOLOGY };

    const drawn = createEcgSampler(() => snapshot, ecgView())(5000, 500);

    expect(Math.max(...drawn)).toBeGreaterThan(0.3);
    expect(drawn).toEqual(
      Array.from(
        sampleEcg(
          curveEcgInputOf(snapshot, "II", { t0Ms: 5000, count: 500, sampleRateHz: 250 }, {}),
        ),
        (value) => value,
      ),
    );
  });
});

describe("the pathology on curve 1", () => {
  const INFERIOR_RCA = EcgPathologySchema.parse({
    preset: "stemiInferiorRca",
    stMm: 2,
    stage: DEFAULT_ECG_PATHOLOGY_STAGE,
    sinceMs: 0,
    previous: { preset: "none", stMm: null, stage: null },
  });

  it("shows an ST change of +1.5 mm at J for stemiInferiorRca at 2 mm in the stage acute, within the tolerance (0.25 mm + 5 %)", () => {
    const plainPatient = monitoredPatient();
    const patient = { ...plainPatient, ecgPathology: INFERIOR_RCA };
    const beat = createBeatSchedule(plainPatient.rhythm)
      .beatsBetween(30_600, 33_000)
      .find((event) => event.qrsMs > 0);
    expect(beat).toBeDefined();
    const onsetMs = beat?.at ?? 0;
    const startMs = onsetMs - 300;
    // The first sample at or after J at 250 Hz (4 ms apart): the ST layer is at its full value there.
    const probeMs = onsetMs + (beat?.qrsMs ?? 0) + 4;

    const plain = createEcgSampler(() => plainPatient, ecgView())(startMs, 250);
    const shown = createEcgSampler(() => patient, ecgView())(startMs, 250);

    const index = Math.round((probeMs - startMs) / 4);
    const changeMm = ((shown.at(index) ?? Number.NaN) - (plain.at(index) ?? Number.NaN)) * 10;
    expect(Math.abs(changeMm - 1.5)).toBeLessThanOrEqual(0.25 + 0.05 * 1.5);
  });

  it("draws a pathology of the preset none exactly as no pathology", () => {
    const patient = {
      ...monitoredPatient(),
      ecgPathology: { ...INFERIOR_RCA, preset: "none" as const, stMm: null, stage: null },
    };

    expect(createEcgSampler(() => patient, ecgView())(30_000, 500)).toEqual(
      createEcgSampler(() => monitoredPatient(), ecgView())(30_000, 500),
    );
  });
});
