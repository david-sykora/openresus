import { describe, expect, it } from "vitest";

import { patientWith } from "../monitoring/patient.test-support.js";
import { historyInputsOf } from "./history-inputs.js";

describe("MonitorB8 12-lead history inputs (B8-L12-010)", () => {
  it("B8-L12-010 takes the rhythm, the pathology, the cable and the artefact flags of the patient", () => {
    const patient = patientWith({
      attachments: { ecgLeads: { set: "twelveLead", off: ["V2"] } },
      flags: { cprInProgress: true, cprQuality: 0.4, motion: true, ecgNoise: true },
    });
    expect(historyInputsOf(patient)).toEqual({
      rhythm: patient.rhythm,
      ecgPathology: patient.ecgPathology,
      cpr: { inProgress: true, quality: 0.4 },
      motion: true,
      ecgNoise: true,
      ecgLeads: { set: "twelveLead", off: ["V2"] },
    });
  });

  it("B8-L12-010 passes a patient without artefacts as such", () => {
    expect(historyInputsOf(patientWith())).toMatchObject({
      cpr: { inProgress: false, quality: 0 },
      motion: false,
      ecgNoise: false,
    });
  });
});
