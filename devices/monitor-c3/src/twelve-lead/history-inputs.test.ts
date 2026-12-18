import { describe, expect, it } from "vitest";

import { EcgPathologySchema } from "@openresus/protocol";

import { monitoredPatient, patientWith } from "../monitoring/fixtures.test-support.js";
import { historyInputsOf } from "./history-inputs.js";

describe("C3-L12-018 the inputs of the ECG that a patient snapshot gives", () => {
  it("C3-L12-018 takes the rhythm, the pathology, the compressions, the motion and noise flags and the cable", () => {
    const pathology = EcgPathologySchema.parse({
      preset: "nsteLateral",
      stMm: 1,
      stage: null,
      sinceMs: 5000,
      previous: { preset: "none", stMm: null, stage: null },
    });
    const patient = {
      ...monitoredPatient({
        flags: { cprInProgress: true, cprQuality: 0.4, motion: true, ecgNoise: true },
        attachments: { ecgLeads: { set: "twelveLead", off: ["V2"] } },
      }),
      ecgPathology: pathology,
    };

    expect(historyInputsOf(patient)).toEqual({
      rhythm: patient.rhythm,
      ecgPathology: pathology,
      cpr: { inProgress: true, quality: 0.4 },
      motion: true,
      ecgNoise: true,
      ecgLeads: { set: "twelveLead", off: ["V2"] },
    });
  });

  it("C3-L12-018 a patient with nothing set gives quiet inputs", () => {
    expect(historyInputsOf(patientWith())).toMatchObject({
      cpr: { inProgress: false },
      motion: false,
      ecgNoise: false,
      ecgLeads: { set: "none", off: [] },
    });
  });
});
