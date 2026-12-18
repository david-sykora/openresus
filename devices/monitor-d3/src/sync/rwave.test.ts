import { describe, expect, it } from "vitest";

import { createFakeClock } from "@openresus/device-sdk";
import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm } from "@openresus/protocol";

import { ASYSTOLE, SINUS_60, patientWith } from "../monitoring/patient.test-support.js";
import { createQrsDetector } from "../monitoring/qrs-detector.js";
import { isRwave, rwavePeakMs } from "./rwave.js";

/** Coarse ventricular fibrillation. */
const VF: PatientRhythm = PatientRhythmSchema.parse({
  id: "vf",
  category: "nonPerfusing",
  generator: { id: "vf-noise", params: { band: 6, shape: "coarse", seeded: true } },
  rateBpm: null,
  amplitudeMv: 0.4,
  seed: 55,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 0.4, rateBpm: 0, qrsMs: 0, pulseless: true },
});

/** The QRS complexes the detector reports for a rhythm in 3.2 s. */
function reported(rhythm: PatientRhythm): readonly (readonly [number, number])[] {
  const clock = createFakeClock(0);
  const found: [number, number][] = [];
  const detector = createQrsDetector({
    clock,
    patient: () => patientWith({ rhythm }),
    onQrs: (at, qrsMs) => {
      found.push([at, qrsMs]);
    },
  });
  clock.advanceBy(3200);
  detector.dispose();
  return found;
}

describe("MonitorD3 R wave", () => {
  it("D3-SYN-008 the peak is the middle of the complex: the onset plus half the duration, rounded", () => {
    expect(rwavePeakMs(1000, 90)).toBe(1045);
    expect(rwavePeakMs(1000, 85)).toBe(1043);
    expect(rwavePeakMs(1000, 0)).toBe(1000);
  });

  it("D3-SYN-010 an R wave per QRS complex of the server rhythm: the detection reports the onset and the duration", () => {
    const found = reported(SINUS_60);
    expect(found.length).toBeGreaterThanOrEqual(3);
    expect(found.every(([, qrsMs]) => qrsMs === 90)).toBe(true);
  });

  it.each([
    ["asystole", ASYSTOLE],
    ["VF", VF],
  ] as const)("D3-SYN-010 OQ-2312 no R wave is detected in %s", (_name, rhythm) => {
    expect(reported(rhythm)).toEqual([]);
  });

  it("D3-SYN-009 D3-SYN-010 a complex counts only while the channels run and the source is valid; a lead change takes the validity of the new source at once", () => {
    expect(isRwave(true, true)).toBe(true);
    expect(isRwave(true, false)).toBe(false);
    expect(isRwave(false, true)).toBe(false);
  });
});
