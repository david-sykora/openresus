import { describe, expect, it } from "vitest";

import { inspirationMinimum } from "./fi-co2.js";
import { REFUSED_RHYTHM, monitoredPatient } from "./patient.test-support.js";

describe("MonitorB8 FiCO2 from the capnogram", () => {
  it("B8-CO2-003 OQ-1441 FiCO2 is 0 with the baseline of the waveform engine", () => {
    expect(inspirationMinimum(monitoredPatient(), 30_000)).toBe(0);
  });

  it("B8-CO2-003 a patient that breathes at a high rate is sampled over its shorter breath", () => {
    expect(inspirationMinimum(monitoredPatient({ vitals: { rr: 40 } }), 30_000)).toBe(0);
  });

  it("B8-CO2-003 a respiratory rate of 0 or without a value gives the baseline", () => {
    expect(inspirationMinimum(monitoredPatient({ vitals: { rr: 0 } }), 30_000)).toBe(0);
  });

  it("B8-CO2-003 chest compressions that modulate the capnogram never give a negative FiCO2", () => {
    const patient = monitoredPatient({ flags: { cprInProgress: true, cprQuality: 0.8 } });
    expect(inspirationMinimum(patient, 30_000)).toBeGreaterThanOrEqual(0);
  });

  it("B8-CO2-003 the capnogram does not depend on the rhythm of the ECG: a rhythm the ECG engine refuses leaves FiCO2 at the baseline", () => {
    const patient = monitoredPatient({ rhythm: REFUSED_RHYTHM, vitals: { etco2: 38 } });
    expect(inspirationMinimum(patient, 30_000)).toBe(0);
  });
});
