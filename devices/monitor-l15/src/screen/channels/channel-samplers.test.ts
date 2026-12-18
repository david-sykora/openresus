import { describe, expect, it } from "vitest";

import { DEFAULT_ECG_PATHOLOGY_STAGE, EcgPathologySchema } from "@openresus/protocol";
import { createBeatSchedule, sampleEcg } from "@openresus/waveforms";

import { patientWith } from "../patient.test-support.js";
import {
  createConstantSampler,
  createCapnogramSampler,
  createEcgSampler,
  createPlethSampler,
  fixedLead,
  leadFromTimeline,
} from "./channel-samplers.js";

import type { TraceSegment } from "../../monitoring/index.js";
import type { PatientOverrides } from "../patient.test-support.js";
import type { LeadAtTime, SamplerSources } from "./channel-samplers.js";

function sourcesOf(overrides: PatientOverrides = {}): SamplerSources {
  const patient = patientWith(overrides);
  return {
    patient: () => patient,
    mainsHz: () => 50,
    shockTimesMs: () => [],
    pacing: () => undefined,
  };
}

const II: LeadAtTime = { lead: "II", factor: 1 };
const START_MS = 30_000;
const COUNT = 500;

/** The smallest and the largest value. */
interface Range {
  readonly min: number;
  readonly max: number;
}

function range(values: readonly number[]): Range {
  return { min: Math.min(...values), max: Math.max(...values) };
}

describe("ecg sampler", () => {
  it("L15-ECG-003 multiplies the trace by the size of the segment that drew it", () => {
    const timeline: readonly TraceSegment[] = [
      { fromMs: 0, source: "II", sizeIndex: 2 },
      { fromMs: 40_000, source: "II", sizeIndex: 4 },
    ];
    const sampler = createEcgSampler(
      sourcesOf(),
      leadFromTimeline(() => timeline),
      0,
    );
    const normal = sampler(START_MS, COUNT);
    const doubled = sampler(40_000, COUNT);
    const plain = createEcgSampler(sourcesOf(), () => II, 0)(40_000, COUNT);
    expect(range(normal).max).toBeGreaterThan(0.3);
    doubled.forEach((value, index) => {
      expect(value).toBeCloseTo((plain.at(index) ?? 0) * 2, 6);
    });
  });

  it("L15-ECG-002 draws the new lead from the time it was selected", () => {
    const switchMs = START_MS + 800;
    const leadAt = (atMs: number): LeadAtTime =>
      atMs < switchMs ? II : { lead: "aVR", factor: 1 };
    const mixed = createEcgSampler(sourcesOf(), leadAt, 0)(START_MS, COUNT);
    const before = createEcgSampler(sourcesOf(), () => II, 0)(START_MS, COUNT);
    const after = createEcgSampler(
      sourcesOf(),
      () => ({ lead: "aVR", factor: 1 }),
      0,
    )(START_MS, COUNT);
    const switchIndex = 200;
    expect(mixed.slice(0, switchIndex)).toEqual(before.slice(0, switchIndex));
    expect(mixed.slice(switchIndex)).toEqual(after.slice(switchIndex));
    expect(before.slice(switchIndex)).not.toEqual(after.slice(switchIndex));
  });

  it("L15-ECG-009 draws the cascade as channel 1 one delay later", () => {
    const delayMs = 5000;
    const cascade = createEcgSampler(sourcesOf(), () => II, delayMs)(START_MS, COUNT);
    const first = createEcgSampler(sourcesOf(), () => II, 0)(START_MS - delayMs, COUNT);
    expect(cascade).toEqual(first);
  });

  it("L15-ECG-010 adds artefact for CPR and for motion", () => {
    const calm = createEcgSampler(sourcesOf(), () => II, 0)(START_MS, COUNT);
    const cpr = createEcgSampler(
      sourcesOf({ flags: { cprInProgress: true, cprQuality: 0.8 } }),
      () => II,
      0,
    )(START_MS, COUNT);
    const motion = createEcgSampler(
      sourcesOf({ flags: { motion: true } }),
      () => II,
      0,
    )(START_MS, COUNT);
    expect(cpr).not.toEqual(calm);
    expect(motion).not.toEqual(calm);
  });

  it("L15-ECG-010 adds mains interference when the patient has ECG noise", () => {
    const calm = createEcgSampler(sourcesOf(), () => II, 0)(START_MS, COUNT);
    const noisy = createEcgSampler(
      sourcesOf({ flags: { ecgNoise: true } }),
      () => II,
      0,
    )(START_MS, COUNT);
    expect(noisy).not.toEqual(calm);
  });

  it("L15-ECG-011 draws no pacemaker spikes on the screen trace: the printed ECG annotates them", () => {
    const patient = patientWith();
    const direct = sampleEcg({
      rhythm: patient.rhythm,
      lead: "II",
      t0Ms: START_MS,
      count: COUNT,
      sampleRateHz: 250,
      overlays: {},
    });
    const drawn = createEcgSampler(
      {
        patient: () => patient,
        mainsHz: () => 50,
        shockTimesMs: () => [],
        pacing: () => undefined,
      },
      () => II,
      0,
    )(START_MS, COUNT);
    expect(drawn).toEqual(Array.from(direct));
  });

  it("L15-SCR-063 gives the same samples for the same time, whatever the request", () => {
    const sampler = createEcgSampler(sourcesOf(), () => II, 0);
    const whole = sampler(START_MS, COUNT);
    const halves = [...sampler(START_MS, 250), ...sampler(START_MS + 1000, 250)];
    expect(halves).toEqual(whole);
  });

  it("L15-SCR-037 draws a flat line before the first patient", () => {
    const sampler = createEcgSampler(
      {
        patient: () => undefined,
        mainsHz: () => 60,
        shockTimesMs: () => [],
        pacing: () => undefined,
      },
      () => II,
      0,
    );
    expect(sampler(START_MS, 5)).toEqual([0, 0, 0, 0, 0]);
  });

  it("L15-ECG-003 draws a lead that has no timeline entry as lead II at size x1.0", () => {
    expect(leadFromTimeline(() => [])(1000)).toEqual(II);
    expect(fixedLead("paddles")(1000)).toEqual(II);
    expect(fixedLead("aVL")(1000)).toEqual({ lead: "aVL", factor: 1 });
  });
});

describe("pleth and capnogram samplers", () => {
  it("L15-SPO-007 draws the pleth from zero at the foot of the pulse up to the perfusion index", () => {
    const values = createPlethSampler(sourcesOf({ vitals: { perfusionIndex: 4 } }))(START_MS, 500);
    const { min, max } = range(values);
    expect(min).toBeGreaterThanOrEqual(-0.001);
    expect(max).toBeGreaterThan(2);
    expect(max).toBeLessThanOrEqual(4.2);
  });

  it("L15-SPO-005 draws a flat pleth when the pulse is lost", () => {
    const values = createPlethSampler(
      sourcesOf({ flags: { pulsePresent: false }, vitals: { perfusionIndex: 0 } }),
    )(START_MS, 200);
    expect(range(values).max).toBeLessThanOrEqual(0.001);
  });

  it("L15-CO2-003 draws the capnogram in mmHg up to the EtCO2 and down to zero", () => {
    const values = createCapnogramSampler(sourcesOf({ vitals: { etco2: 40, rr: 15 } }))(
      START_MS,
      20 * 20,
    );
    const { min, max } = range(values);
    expect(min).toBeLessThan(2);
    expect(max).toBeGreaterThan(30);
    expect(max).toBeLessThan(48);
  });

  it("L15-CO2-006 draws compression oscillations in the capnogram during CPR", () => {
    const calm = createCapnogramSampler(sourcesOf({ vitals: { etco2: 40, rr: 15 } }))(
      START_MS,
      400,
    );
    const cpr = createCapnogramSampler(
      sourcesOf({
        vitals: { etco2: 40, rr: 15 },
        flags: { cprInProgress: true, cprQuality: 0.8 },
      }),
    )(START_MS, 400);
    expect(cpr).not.toEqual(calm);
  });

  it("L15-CO2-003 draws zero before the first patient", () => {
    const sampler = createCapnogramSampler({
      patient: () => undefined,
      mainsHz: () => 50,
      shockTimesMs: () => [],
      pacing: () => undefined,
    });
    expect(sampler(START_MS, 3)).toEqual([0, 0, 0]);
  });
});

describe("createConstantSampler", () => {
  it("L15-CO2-001 gives the same value for every sample whatever the time", () => {
    const sample = createConstantSampler(25);
    expect(sample(0, 3)).toEqual([25, 25, 25]);
    expect(sample(12_345, 2)).toEqual([25, 25]);
  });
});

/** The ST change at J that the preset data states for `stemiInferiorRca` in lead II at the default ST value, in millimetres. */
const INFERIOR_RCA_LEAD_II_MM = 1.5;

/** The tolerance of the preset data for that value: 0.25 mm + 5 % of the target. */
const ST_TOLERANCE_MM = 0.25 + 0.05 * INFERIOR_RCA_LEAD_II_MM;

const INFERIOR_RCA = EcgPathologySchema.parse({
  preset: "stemiInferiorRca",
  stMm: 2,
  stage: DEFAULT_ECG_PATHOLOGY_STAGE,
  sinceMs: 0,
  previous: { preset: "none", stMm: null, stage: null },
});

describe("the pathology on the lead II channel", () => {
  const withPathology = (pathology: typeof INFERIOR_RCA): SamplerSources => {
    const patient = { ...patientWith(), ecgPathology: pathology };
    return { ...sourcesOf(), patient: () => patient };
  };

  it("shows an ST change of +1.5 mm at J for stemiInferiorRca at 2 mm in the stage acute, within the tolerance", () => {
    const patient = patientWith();
    const beat = createBeatSchedule(patient.rhythm)
      .beatsBetween(START_MS + 600, START_MS + 3000)
      .find((event) => event.qrsMs > 0);
    expect(beat).toBeDefined();
    const onsetMs = beat?.at ?? 0;
    const startMs = onsetMs - 300;
    // The first sample at or after J at 250 Hz (4 ms apart): the ST layer is at its full value there.
    const probeMs = onsetMs + (beat?.qrsMs ?? 0) + 4;

    const plain = createEcgSampler(sourcesOf(), () => II, 0)(startMs, 250);
    const shown = createEcgSampler(withPathology(INFERIOR_RCA), () => II, 0)(startMs, 250);

    const index = Math.round((probeMs - startMs) / 4);
    const changeMm = ((shown.at(index) ?? Number.NaN) - (plain.at(index) ?? Number.NaN)) * 10;
    expect(Math.abs(changeMm - INFERIOR_RCA_LEAD_II_MM)).toBeLessThanOrEqual(ST_TOLERANCE_MM);
  });

  it("draws a pathology of the preset none exactly as no pathology", () => {
    const none = createEcgSampler(
      withPathology({ ...INFERIOR_RCA, preset: "none", stMm: null, stage: null }),
      () => II,
      0,
    )(START_MS, COUNT);

    expect(none).toEqual(createEcgSampler(sourcesOf(), () => II, 0)(START_MS, COUNT));
  });
});
