import { describe, expect, it } from "vitest";

import { patientWith } from "../screen/patient.test-support.js";
import { advisoryOf, hasPulse, isLowPerfusion } from "./spo2-status.js";

describe("L15-SPO-002 pulse", () => {
  it("L15-SPO-002 needs the probe and a pulse", () => {
    expect(hasPulse(patientWith())).toBe(true);
    expect(hasPulse(patientWith({ attachments: { spo2Probe: false } }))).toBe(false);
    expect(hasPulse(patientWith({ flags: { pulsePresent: false } }))).toBe(false);
    expect(hasPulse(undefined)).toBe(false);
  });
});

describe("L15-SPO-005 perfusion", () => {
  it("L15-SPO-005 OQ-259 is low below the perfusion index threshold", () => {
    expect(isLowPerfusion(patientWith({ vitals: { perfusionIndex: 0.1 } }))).toBe(true);
    expect(isLowPerfusion(patientWith({ vitals: { perfusionIndex: 4.5 } }))).toBe(false);
    expect(isLowPerfusion(patientWith({ vitals: { perfusionIndex: null } }))).toBe(false);
  });
});

describe("L15-SPO-009 advisory", () => {
  it("L15-SPO-009 calls for the COHb advisory above 10 % and the MetHb advisory above 3 %", () => {
    expect(advisoryOf(patientWith({ vitals: { cohb: 10.5 } }))).toBe("cohb");
    expect(advisoryOf(patientWith({ vitals: { methb: 3.5 } }))).toBe("methb");
    expect(advisoryOf(patientWith({ vitals: { cohb: 10, methb: 3 } }))).toBe("none");
  });

  it("L15-SPO-009 names COHb first when both are high and none without the probe", () => {
    expect(advisoryOf(patientWith({ vitals: { cohb: 12, methb: 5 } }))).toBe("cohb");
    expect(
      advisoryOf(patientWith({ vitals: { cohb: 12 }, attachments: { spo2Probe: false } })),
    ).toBe("none");
    expect(advisoryOf(undefined)).toBe("none");
  });
});
