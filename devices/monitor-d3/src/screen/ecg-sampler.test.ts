import { describe, expect, it } from "vitest";

import { ECG_SAMPLE_RATE_HZ, sampleEcg } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { withTrace } from "../monitoring/ecg-trace.js";
import { REFUSED_RHYTHM, cabledPatient, patientWith } from "../monitoring/patient.test-support.js";
import { createEcgSampler } from "./ecg-sampler.js";

import type { Trace } from "../monitoring/ecg-trace.js";

/** What the engine draws for a lead over a run of samples. */
function engineRun(
  lead: EcgLead,
  t0Ms: number,
  count: number,
  patient = cabledPatient(),
): readonly number[] {
  return Array.from(
    sampleEcg({
      rhythm: patient.rhythm,
      pathology: patient.ecgPathology,
      lead,
      t0Ms,
      count,
      sampleRateHz: ECG_SAMPLE_RATE_HZ,
      overlays: {},
    }),
  );
}

/** The sampler of a history on a patient. */
function samplerOf(trace: Trace, patient = cabledPatient()): ReturnType<typeof createEcgSampler> {
  return createEcgSampler({ patient: () => patient, trace: () => trace });
}

describe("MonitorD3 ECG row sampler", () => {
  it("D3-ECG-020 an ECG row draws the lead of its history from the waveform engine, in mV", () => {
    const trace = withTrace([], "II", 0);
    expect(samplerOf(trace)(1000, 50)).toEqual(engineRun("II", 1000, 50));
  });

  it("D3-ECG-027 a new lead continues from the sweep position: the samples before the change are the old lead's, after it the new lead's", () => {
    const trace = withTrace(withTrace([], "II", 0), "III", 1000);
    const step = 1000 / ECG_SAMPLE_RATE_HZ;
    const values = samplerOf(trace)(1000 - 5 * step, 10);
    expect(values.slice(0, 5)).toEqual(engineRun("II", 1000 - 5 * step, 5));
    expect(values.slice(5)).toEqual(engineRun("III", 1000, 5));
  });

  it("D3-ECG-027 the times at which the row has no valid signal give the baseline, a flat line that the dashed line replaces", () => {
    const trace = withTrace(withTrace([], "II", 0), undefined, 1000);
    const values = samplerOf(trace)(1500, 20);
    expect(values).toEqual(Array.from({ length: 20 }, () => 0));
  });

  it("D3-ECG-028 the artefacts of chest compressions are drawn on the lead, the Pads source included (the pads draw lead II)", () => {
    const quiet = cabledPatient();
    const busy = cabledPatient({ flags: { cprInProgress: true, cprQuality: 1 } });
    const trace = withTrace([], "II", 0);
    expect(samplerOf(trace, busy)(2000, 100)).not.toEqual(samplerOf(trace, quiet)(2000, 100));
  });

  it("D3-ECG-020 no patient and a rhythm the engine refuses give the baseline", () => {
    const trace = withTrace([], "II", 0);
    expect(createEcgSampler({ patient: () => undefined, trace: () => trace })(0, 4)).toEqual([
      0, 0, 0, 0,
    ]);
    expect(samplerOf(trace, patientWith({ rhythm: REFUSED_RHYTHM }))(0, 4)).toEqual([0, 0, 0, 0]);
  });

  it("D3-ECG-027 an empty history has no valid signal: the baseline", () => {
    expect(samplerOf([])(0, 3)).toEqual([0, 0, 0]);
  });

  it("D3-ECG-027 the history is read at every call: a change of the history applies without a new sampler", () => {
    let trace: Trace = withTrace([], "II", 0);
    const sampler = createEcgSampler({ patient: () => cabledPatient(), trace: () => trace });
    const before = sampler(2000, 30);
    trace = withTrace(trace, undefined, 1000);
    const after = sampler(2000, 30);
    expect(before).toEqual(engineRun("II", 2000, 30));
    expect(after).toEqual(Array.from({ length: 30 }, () => 0));
  });
});
