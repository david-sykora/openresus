import { describe, expect, it } from "vitest";

import { inspirationMinimum } from "./fi-co2.js";
import { patientWith } from "./patient.test-support.js";

describe("MonitorD3 FiCO2", () => {
  it("D3-CO2-004 OQ-2185 FiCO2 is the minimum of the last inspiration of the capnogram, 0 with the baseline of the waveform engine", () => {
    const patient = patientWith({ attachments: { co2Line: true }, vitals: { etco2: 38, rr: 12 } });
    expect(inspirationMinimum(patient, 30_000)).toBe(0);
    expect(inspirationMinimum(patient, 71_234)).toBe(0);
  });

  it("D3-CO2-004 the window reaches back one breath, between 1 s and 10 s: a patient without a respiratory rate still gives a value", () => {
    expect(inspirationMinimum(patientWith({ vitals: { etco2: 38, rr: 0 } }), 30_000)).toBe(0);
    expect(inspirationMinimum(patientWith({ vitals: { etco2: 38, rr: 60 } }), 30_000)).toBe(0);
    expect(inspirationMinimum(patientWith({ vitals: { etco2: null, rr: null } }), 30_000)).toBe(0);
  });

  it("D3-CO2-013 during compressions the minimum is never negative", () => {
    const patient = patientWith({
      vitals: { etco2: 20, rr: 10 },
      flags: { cprInProgress: true, cprQuality: 0.8 },
    });
    expect(inspirationMinimum(patient, 45_000)).toBeGreaterThanOrEqual(0);
  });
});
