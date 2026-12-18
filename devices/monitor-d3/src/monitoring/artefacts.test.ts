import { describe, expect, it } from "vitest";

import {
  CPR_RATE_CPM,
  MAINS_AMPLITUDE_MV,
  MAINS_HZ,
  MOTION_INTENSITY,
  cprOverlayOf,
  ecgOverlaysOf,
} from "./artefacts.js";
import { cabledPatient } from "./patient.test-support.js";

describe("MonitorD3 ECG artefacts", () => {
  it("D3-ECG-028 a patient without compressions, motion and noise adds no artefact", () => {
    expect(ecgOverlaysOf(cabledPatient())).toEqual({});
    expect(cprOverlayOf(cabledPatient())).toBeUndefined();
  });

  it("D3-ECG-028 OQ-2429 chest compressions add (110 per minute) the compression overlay with the quality of the patient", () => {
    const patient = cabledPatient({ flags: { cprInProgress: true, cprQuality: 0.8 } });
    expect(CPR_RATE_CPM).toBe(110);
    expect(ecgOverlaysOf(patient)).toEqual({ cpr: { rateCpm: CPR_RATE_CPM, quality: 0.8 } });
  });

  it("D3-ECG-028 OQ-2429 motion (0.5) and electrical noise (50 Hz, 0.05 mV) add their artefacts", () => {
    const patient = cabledPatient({ flags: { motion: true, ecgNoise: true } });
    expect([MOTION_INTENSITY, MAINS_HZ, MAINS_AMPLITUDE_MV]).toEqual([0.5, 50, 0.05]);
    expect(ecgOverlaysOf(patient)).toEqual({
      motion: { intensity: MOTION_INTENSITY },
      mains: { frequencyHz: MAINS_HZ, amplitudeMv: MAINS_AMPLITUDE_MV },
    });
  });
});
