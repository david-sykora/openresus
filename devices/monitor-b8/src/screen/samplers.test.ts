import { describe, expect, it } from "vitest";

import { planSweep } from "@openresus/device-sdk/sweep";
import { catalogues, createTranslator } from "@openresus/i18n";
import { monitorB8FactoryProfile } from "@openresus/protocol";
import type { PatientSnapshot } from "@openresus/protocol";
import { ECG_SAMPLE_RATE_HZ, PLETH_SAMPLE_RATE_HZ, sampleEcg } from "@openresus/waveforms";

import { ecgOverlaysOf } from "../monitoring/artefacts.js";
import { monitoringAt, viewOf as monitorView } from "../monitoring/monitoring.test-support.js";
import { REFUSED_RHYTHM, monitoredPatient } from "../monitoring/patient.test-support.js";
import { areaWithPanel } from "./field-layout.js";
import { createSampler } from "./samplers.js";
import { PX_PER_MM, capnogramRateHz, sampleRateOf, sweepConfigOf } from "./sweep.js";
import { fieldsOf } from "./waveform-fields.js";

import type { FieldView } from "./waveform-fields.js";

const i18n = createTranslator({ locale: "en", catalogues });

function fieldFor(
  id: string,
  patient: PatientSnapshot,
  untilMs = 30_000,
  settings = monitorB8FactoryProfile,
): FieldView {
  const view = monitorView(monitoringAt(patient, untilMs, settings), patient, settings);
  const found = fieldsOf(settings, areaWithPanel(false), i18n, view).find(
    (field) => field.id === id,
  );
  if (found === undefined) {
    throw new Error(`No field ${id}`);
  }
  return found;
}

function samplesOf(
  field: FieldView,
  patient: PatientSnapshot | undefined,
  t0Ms = 40_000,
  count = 250,
): readonly number[] {
  return createSampler({ field: () => field, patient: () => patient })(t0Ms, count);
}

describe("MonitorB8 trace samplers", () => {
  it("B8-ECG-057 an ECG row draws no shock artefact: no sample of the row stands at the 4 mV rail of the waveform engine", () => {
    const patient = monitoredPatient();
    const field = fieldFor("ecg1", patient);
    const trace = field.trace;
    if (trace.kind !== "ecg") {
      throw new Error("The first field is not an ECG row");
    }

    const values = samplesOf(field, patient, 40_000, 1250);

    expect(Math.max(...values.map((value) => Math.abs(value / trace.pxPerMv)))).toBeLessThan(4);
  });

  it("B8-ECG-012 an ECG row draws mV times px per mV: 34 px at 1x and the double at 2x", () => {
    const patient = monitoredPatient();
    const mv = sampleEcg({
      rhythm: patient.rhythm,
      pathology: patient.ecgPathology,
      lead: "II",
      t0Ms: 40_000,
      count: 250,
      sampleRateHz: ECG_SAMPLE_RATE_HZ,
      overlays: {},
    });
    const one = samplesOf(fieldFor("ecg1", patient), patient);
    expect(one[0]).toBeCloseTo((mv[0] ?? 0) * 34, 4);
    expect(Math.max(...one)).toBeCloseTo(Math.max(...mv) * 34, 3);
    const two = samplesOf(
      fieldFor("ecg1", patient, 30_000, {
        ...monitorB8FactoryProfile,
        ecg: { ...monitorB8FactoryProfile.ecg, size: "2x" },
      }),
      patient,
    );
    expect(Math.max(...two)).toBeCloseTo(Math.max(...one) * 2, 3);
    expect(Math.max(...one)).toBeGreaterThan(10);
  });

  it("B8-ECG-006 the sampler reads the field when a frame asks: a lead chosen in the menu changes the trace without a new sampler", () => {
    const patient = monitoredPatient();
    let field = fieldFor("ecg1", patient);
    const sampler = createSampler({ field: () => field, patient: () => patient });
    const before = sampler(40_000, 250);
    const settings = {
      ...monitorB8FactoryProfile,
      ecg: { ...monitorB8FactoryProfile.ecg, ecg1Lead: "aVR" as const },
    };
    field = fieldFor("ecg1", patient, 30_000, settings);
    const after = sampler(40_000, 250);
    expect(after).not.toEqual(before);
    expect(field.trace).toMatchObject({ lead: "aVR" });
  });

  it("B8-ECG-015 OQ-1437 chest compressions, motion and noise add the artefact of the waveform engine to the ECG rows", () => {
    const plain = monitoredPatient();
    const noisy = monitoredPatient({
      flags: { motion: true, ecgNoise: true, cprInProgress: true, cprQuality: 0.5 },
    });
    expect(Object.keys(ecgOverlaysOf(plain))).toEqual([]);
    expect(Object.keys(ecgOverlaysOf(noisy)).toSorted()).toEqual(["cpr", "mains", "motion"]);
    expect(samplesOf(fieldFor("ecg1", noisy), noisy)).not.toEqual(
      samplesOf(fieldFor("ecg1", plain), plain),
    );
  });

  it("B8-ECG-018 B8-SPO-010 B8-CO2-008 a flat trace, a patient that is not there and a rhythm the engine refuses give the baseline", () => {
    const patient = monitoredPatient();
    const flat = fieldFor(
      "ecg1",
      monitoredPatient({ attachments: { ecgLeads: { set: "none", off: [] } } }),
      5000,
    );
    expect(new Set(samplesOf(flat, patient))).toEqual(new Set([0]));
    expect(new Set(samplesOf(fieldFor("ecg1", patient), undefined))).toEqual(new Set([0]));
    const refused = monitoredPatient({ rhythm: REFUSED_RHYTHM });
    expect(new Set(samplesOf(fieldFor("ecg1", refused), refused))).toEqual(new Set([0]));
  });

  it("B8-SPO-006 the pleth is 49 % of the row (104 px) at 1x for a perfusion index of 1 % or more and in proportion below", () => {
    const strong = monitoredPatient({ vitals: { perfusionIndex: 4 } });
    const weak = monitoredPatient({ vitals: { perfusionIndex: 0.5 } });
    const full = samplesOf(fieldFor("pleth", strong), strong, 40_000, 200);
    const half = samplesOf(fieldFor("pleth", weak), weak, 40_000, 200);
    expect(Math.max(...full)).toBeGreaterThan(90);
    expect(Math.max(...full)).toBeLessThanOrEqual(104.01);
    expect(Math.max(...half)).toBeCloseTo(Math.max(...full) / 2, 0);
    expect(Math.min(...full)).toBeGreaterThanOrEqual(0);
  });

  it("B8-SPO-006 at 4x the pulse is 416 px high, reaches the top edge of the row and is clipped there by the sweep", () => {
    const patient = monitoredPatient({ vitals: { perfusionIndex: 4 } });
    const settings = {
      ...monitorB8FactoryProfile,
      spo2: { ...monitorB8FactoryProfile.spo2, size: "4x" as const },
    };
    const field = fieldFor("pleth", patient, 30_000, settings);
    expect(field.trace).toEqual({ kind: "pleth", pulsePx: 416 });
    const peak = Math.max(...samplesOf(field, patient, 40_000, 200));
    expect(peak).toBeGreaterThan(field.baselineY);
    const config = sweepConfigOf(
      field,
      "#fff",
      40_000,
      createSampler({ field: () => field, patient: () => patient }),
    );
    const points = planSweep(config, undefined, 43_000).commands.flatMap((command) =>
      command.kind === "polyline" ? command.points : [],
    );
    expect(Math.min(...points.map((point) => point.y))).toBe(config.rect.y + config.mapping.minY);
    expect(Math.max(...points.map((point) => point.y))).toBeLessThanOrEqual(
      config.rect.y + config.mapping.maxY,
    );
  });

  it("B8-SPO-006 a perfusion index of 0 gives a flat pleth", () => {
    const patient = monitoredPatient({ vitals: { perfusionIndex: 0 } });
    expect(new Set(samplesOf(fieldFor("pleth", patient), patient))).toEqual(new Set([0]));
  });

  it("B8-CO2-005 B8-CO2-006 the capnogram plateau is at the EtCO2 of the server in px of the scale, and rr 0 gives the line at zero", () => {
    const patient = monitoredPatient({ vitals: { etco2: 40, rr: 12 } });
    const field = fieldFor("co2", patient);
    const values = samplesOf(field, patient, 40_000, 400);
    const pxPerMmHg = (213 - 1 - 2) / 50;
    expect(Math.max(...values)).toBeGreaterThan(30 * pxPerMmHg);
    expect(Math.max(...values)).toBeLessThanOrEqual(40.5 * pxPerMmHg);
    const apnea = monitoredPatient({ vitals: { rr: 0 } });
    expect(Math.max(...samplesOf(fieldFor("co2", apnea), apnea, 40_000, 400))).toBe(0);
  });

  it("B8-CO2-005 the capnogram follows the compressions the server provides", () => {
    const plain = monitoredPatient();
    const cpr = monitoredPatient({ flags: { cprInProgress: true, cprQuality: 0.9 } });
    expect(samplesOf(fieldFor("co2", cpr), cpr, 40_000, 400)).not.toEqual(
      samplesOf(fieldFor("co2", plain), plain, 40_000, 400),
    );
    const arrest = monitoredPatient({
      flags: { cprInProgress: true, cprQuality: 0.8 },
      vitals: { rr: 0, etco2: 18 },
    });
    expect(Math.max(...samplesOf(fieldFor("co2", arrest), arrest, 40_000, 400))).toBeGreaterThan(0);
  });
});

describe("MonitorB8 sample rates", () => {
  it("B8-ECG-014 B8-CO2-007 the ECG and the pleth are drawn from the rates of the waveform engine and the capnogram from one sample per px, at least the rate of the engine", () => {
    const patient = monitoredPatient();
    expect(sampleRateOf(fieldFor("ecg1", patient))).toBe(ECG_SAMPLE_RATE_HZ);
    expect(sampleRateOf(fieldFor("ecg2", patient))).toBe(ECG_SAMPLE_RATE_HZ);
    expect(sampleRateOf(fieldFor("pleth", patient))).toBe(PLETH_SAMPLE_RATE_HZ);
    expect(capnogramRateHz(0.625)).toBe(20);
    expect(capnogramRateHz(6.25)).toBe(Math.max(20, Math.ceil(6.25 * PX_PER_MM)));
    expect(capnogramRateHz(50)).toBe(Math.ceil(50 * PX_PER_MM));
  });
});
