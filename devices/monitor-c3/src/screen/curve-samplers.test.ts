import { describe, expect, it } from "vitest";

import { DEFAULT_ECG_PATHOLOGY_STAGE, EcgPathologySchema } from "@openresus/protocol";
import { ECG_SAMPLE_RATE_HZ, createBeatSchedule, sampleEcg } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { freshChannels, monitoredPatient } from "../monitoring/fixtures.test-support.js";
import { curveEcgInputOf } from "./curve-ecg-input.js";
import { createEcgSampler } from "./curve-samplers.js";
import { sweepConfigOf } from "./curve-sweep.js";
import { curveViewsOf } from "./curve-view.js";
import { fieldRect } from "./geometry.js";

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

describe("the shock artefact on the curves", () => {
  const SHOCK_MS = 30_000;
  const RAIL_MV = 4;
  const STEP_MS = 4;

  function viewOf(lead: EcgLead, inverted = false, filter20Hz = false): CurveView {
    return { ...ecgView(), lead: { lead, inverted }, filter20Hz };
  }

  it("C3-ECG-036 a sample 50 ms after a shock stands at the rail, in lead II and with the pads lead", () => {
    for (const lead of ["II", "III", "aVR", "V1"] as const) {
      const values = createEcgSampler(
        () => monitoredPatient(),
        viewOf(lead),
        undefined,
        () => [SHOCK_MS],
      )(SHOCK_MS + 50, 1);

      expect(Math.abs(values.at(0) ?? 0)).toBe(RAIL_MV);
    }
  });

  it("C3-ECG-036 the rail lasts 150 ms and then returns exponentially to the signal", () => {
    const shocked = createEcgSampler(
      () => monitoredPatient(),
      viewOf("II"),
      undefined,
      () => [SHOCK_MS],
    );
    const plain = createEcgSampler(() => monitoredPatient(), viewOf("II"));
    const during = shocked(SHOCK_MS, 37);
    const after = shocked(SHOCK_MS + 148, 20);
    const lateShocked = shocked(SHOCK_MS + 5000, 100);

    expect(during.every((value) => Math.abs(value) === RAIL_MV)).toBe(true);
    expect(Math.abs(after.at(5) ?? 0)).toBeGreaterThan(RAIL_MV * 0.9);
    expect(
      lateShocked.every(
        (value, index) => Math.abs(value - (plain(SHOCK_MS + 5000, 100).at(index) ?? 0)) < 1e-3,
      ),
    ).toBe(true);
  });

  it("C3-ECG-036 a sample before the shock is as it is without a shock", () => {
    const plain = createEcgSampler(() => monitoredPatient(), viewOf("II"))(SHOCK_MS - 500, 100);
    const shocked = createEcgSampler(
      () => monitoredPatient(),
      viewOf("II"),
      undefined,
      () => [SHOCK_MS],
    )(SHOCK_MS - 500, 100);

    expect(shocked).toEqual(plain);
    expect(plain.length).toBe(100);
    expect(STEP_MS * plain.length).toBeLessThanOrEqual(500);
  });

  it("C3-ECG-036 the latest shock restarts the artefact from its own time", () => {
    const values = createEcgSampler(
      () => monitoredPatient(),
      viewOf("II"),
      undefined,
      () => [SHOCK_MS, SHOCK_MS + 1000],
    )(SHOCK_MS + 1050, 1);

    expect(Math.abs(values.at(0) ?? 0)).toBe(RAIL_MV);
  });

  it("C3-ECG-036 the shock times are read for every request", () => {
    const times: number[] = [];
    const sampler = createEcgSampler(
      () => monitoredPatient(),
      viewOf("II"),
      undefined,
      () => times,
    );

    const before = sampler(SHOCK_MS, 5);
    times.push(SHOCK_MS);
    const after = sampler(SHOCK_MS, 5);

    expect(before).not.toEqual(after);
    expect(after.every((value) => Math.abs(value) === RAIL_MV)).toBe(true);
  });

  it("C3-ECG-036 the -aVR curve is the artefact of aVR upside down", () => {
    const upright = createEcgSampler(
      () => monitoredPatient(),
      viewOf("aVR"),
      undefined,
      () => [SHOCK_MS],
    )(SHOCK_MS + 50, 1);
    const inverted = createEcgSampler(
      () => monitoredPatient(),
      viewOf("aVR", true),
      undefined,
      () => [SHOCK_MS],
    )(SHOCK_MS + 50, 1);

    expect(inverted.at(0)).toBe(-(upright.at(0) ?? 0));
  });

  it("C3-ECG-036 C3-ECG-016 the 20 Hz filter smooths the artefact like the rest of the curve", () => {
    const view = viewOf("II", false, true);
    const values = createEcgSampler(
      () => monitoredPatient(),
      view,
      undefined,
      () => [SHOCK_MS],
    )(SHOCK_MS - STEP_MS * 2, 8);

    expect(values.at(0)).not.toBe(RAIL_MV);
    expect(Math.abs(values.at(7) ?? 0)).toBeGreaterThan(RAIL_MV * 0.9);
  });

  it("C3-ECG-036 a curve of the sweep configuration reads the shocks of the device", () => {
    const config = sweepConfigOf(
      { ...ecgView(), lead: { lead: "II", inverted: false }, filter20Hz: false },
      fieldRect("curve1"),
      "inverted",
      () => monitoredPatient(),
      undefined,
      () => [SHOCK_MS],
    );

    expect(Math.abs(config.sample(SHOCK_MS + 50, 1).at(0) ?? 0)).toBe(RAIL_MV);
  });
});
