import { describe, expect, it } from "vitest";

import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import {
  ASYSTOLE,
  FINE_FIBRILLATION,
  SINUS_60,
  VENTRICULAR_FIBRILLATION,
  patientWith,
} from "../monitoring/patient.test-support.js";
import { INPUT } from "../therapy/therapy.test-support.js";
import { decideAnalysis, electrodesOf, isShockAdvised } from "./aed-decision.js";

import type { TherapyInput } from "../therapy/therapy-model.js";

/** A ventricular tachycardia with the given rate and QRS width. */
function tachycardia(rateBpm: number, qrsMs: number): PatientRhythm {
  return PatientRhythmSchema.parse({
    id: "vt",
    category: "nonPerfusing",
    generator: { id: "ventricular", params: {} },
    rateBpm,
    amplitudeMv: 1,
    seed: 1_234_567_893,
    startedAtMs: 0,
    shockAdvisory: { peakToPeakMv: 1, rateBpm, qrsMs, pulseless: true },
  });
}

/** The input with the patient in a rhythm; pulseless unless the test says otherwise. */
function inputWith(rhythm: PatientRhythm, pulsePresent = false): TherapyInput {
  return { ...INPUT, patient: patientWith({ rhythm, flags: { pulsePresent } }) };
}

describe("MonitorD3 AED shock advisory decision", () => {
  it.each([
    ["coarse ventricular fibrillation", VENTRICULAR_FIBRILLATION, true],
    ["a fast wide pulseless tachycardia", tachycardia(180, 200), true],
    ["fine ventricular fibrillation (intermediate)", FINE_FIBRILLATION, false],
    ["a slow tachycardia (intermediate)", tachycardia(100, 200), false],
    ["a narrow tachycardia (intermediate)", tachycardia(180, 100), false],
    ["asystole", ASYSTOLE, false],
    ["sinus rhythm", SINUS_60, false],
  ] as const)("D3-AED-034 with the default settings %s gives shock %s", (_name, rhythm, shock) => {
    expect(decideAnalysis(inputWith(rhythm), "auto")).toEqual({
      shock,
      forced: false,
      consumed: false,
    });
    expect(isShockAdvised(inputWith(rhythm))).toBe(shock);
  });

  it("D3-AED-034 a fast wide tachycardia with a pulse is shocked: the decision looks at the ECG only", () => {
    expect(decideAnalysis(inputWith(tachycardia(180, 200), true), "auto").shock).toBe(true);
  });

  it.each([
    ["shock", ASYSTOLE, true],
    ["noShock", VENTRICULAR_FIBRILLATION, false],
  ] as const)(
    "D3-AED-034 D3-AED-044 the forced decision %s wins over the rhythm, is marked forced and is consumed",
    (override, rhythm, shock) => {
      expect(decideAnalysis(inputWith(rhythm), override)).toEqual({
        shock,
        forced: true,
        consumed: true,
      });
    },
  );

  it("D3-AED-070 D3-AED-043 the continued analysis and the monitoring never use the forced decision", () => {
    expect(isShockAdvised(inputWith(ASYSTOLE))).toBe(false);
  });

  it("D3-AED-034 OQ-2456 without any patient snapshot the decision is noShock and a forced decision is not used", () => {
    expect(decideAnalysis({ ...INPUT, patient: undefined }, "shock")).toEqual({
      shock: false,
      forced: false,
      consumed: false,
    });
    expect(isShockAdvised({ ...INPUT, patient: undefined })).toBe(false);
  });

  it("D3-AED-020 the electrodes: the cable is checked first, then the pads", () => {
    expect(electrodesOf({ ...INPUT, therapyCable: false, padsOn: false })).toBe("connectCable");
    expect(electrodesOf({ ...INPUT, therapyCable: false, padsOn: true })).toBe("connectCable");
    expect(electrodesOf({ ...INPUT, therapyCable: true, padsOn: false })).toBe("applyPads");
    expect(electrodesOf({ ...INPUT, therapyCable: true, padsOn: true })).toBe("usable");
  });
});
