import { describe, expect, it } from "vitest";

import { patientWith } from "../screen/patient.test-support.js";
import { historyInputsOf } from "./history-inputs.js";

describe("historyInputsOf", () => {
  it("L15-L12-015 takes the rhythm, pathology, compressions, flags and ECG leads of the snapshot", () => {
    const patient = patientWith({
      flags: { cprInProgress: true, cprQuality: 0.75, motion: true, ecgNoise: true },
      attachments: { ecgLeads: { set: "twelveLead", off: ["V2"] } },
    });
    expect(historyInputsOf(patient)).toEqual({
      rhythm: patient.rhythm,
      ecgPathology: patient.ecgPathology,
      cpr: { inProgress: true, quality: 0.75 },
      motion: true,
      ecgNoise: true,
      ecgLeads: { set: "twelveLead", off: ["V2"] },
    });
  });

  it("L15-L12-015 leaves out what does not decide the ECG", () => {
    const base = historyInputsOf(patientWith());
    const other = historyInputsOf(
      patientWith({
        vitals: { hr: 150, spo2: 80 },
        attachments: { pads: false, spo2Probe: false },
        flags: { forceMeasurable: true, pulsePresent: false, pacingCaptured: true },
      }),
    );
    expect(other).toEqual(base);
  });
});
