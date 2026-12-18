import { describe, expect, it } from "vitest";

import { co2LookOf } from "./co2-look.js";
import { patientWith } from "./patient.test-support.js";

import type { PatientOverrides } from "./patient.test-support.js";

/** The CO2 of compressions of an intubated patient in cardiac arrest, with the changes of a test. */
function compressionEtco2(
  vitals: NonNullable<PatientOverrides["vitals"]>,
  flags: NonNullable<PatientOverrides["flags"]> = {},
): number | undefined {
  return co2LookOf(
    patientWith({
      attachments: { co2Line: true },
      vitals,
      flags: { cprInProgress: true, cprQuality: 0.8, ...flags },
    }),
  ).compressionEtco2;
}

describe("MonitorD3 look at the CO2 of a patient", () => {
  it("D3-CO2-005 the line is the sampling line of the snapshot; without a patient there is none", () => {
    expect(co2LookOf(undefined)).toEqual({ lineOn: false, compressionEtco2: undefined });
    expect(co2LookOf(patientWith({})).lineOn).toBe(false);
    expect(co2LookOf(patientWith({ attachments: { co2Line: true } })).lineOn).toBe(true);
  });

  it("D3-CO2-013 compressions without breaths bring the EtCO2 of the server, with rr 0 and with no rr", () => {
    expect(compressionEtco2({ etco2: 14, rr: 0 })).toBe(14);
    expect(compressionEtco2({ etco2: 14, rr: null })).toBe(14);
  });

  it("D3-CO2-013 there is none while the patient breathes or is ventilated, without compressions, at quality 0 and without EtCO2", () => {
    expect(compressionEtco2({ etco2: 14, rr: 10 })).toBeUndefined();
    expect(compressionEtco2({ etco2: 14, rr: 0 }, { cprInProgress: false })).toBeUndefined();
    expect(compressionEtco2({ etco2: 14, rr: 0 }, { cprQuality: 0 })).toBeUndefined();
    expect(compressionEtco2({ etco2: 0, rr: 0 })).toBeUndefined();
    expect(compressionEtco2({ etco2: null, rr: 0 })).toBeUndefined();
  });
});
