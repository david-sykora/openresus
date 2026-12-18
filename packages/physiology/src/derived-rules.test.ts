import { describe, expect, it } from "vitest";

import {
  CPR_ETCO2_BASE_MMHG,
  CPR_ETCO2_SPAN_MMHG,
  PACING_PAUSED_RATE_FACTOR,
  cprEtco2,
  effectivePacingRate,
  isPacingCaptured,
  isPacingStopped,
  isPulsePresent,
  usesPacedVitals,
  withPacedVitals,
} from "./derived-rules.js";
import { normalVitals, sinusPatient } from "./fixtures.test-support.js";

import type { PacingDemand, PatientState } from "./patient-state.js";

function pacing(overrides: Partial<PacingDemand> = {}): PacingDemand {
  return { on: true, rateBpm: 90, currentMa: 70, paused: false, updatedAtMs: 0, ...overrides };
}

function paced(overrides: Partial<PacingDemand> = {}): PatientState {
  return { ...sinusPatient(), pacing: pacing(overrides) };
}

describe("effectivePacingRate", () => {
  it("is the set rate while running", () => {
    expect(effectivePacingRate(pacing())).toBe(90);
  });

  it("is a quarter of the set rate while paused", () => {
    expect(PACING_PAUSED_RATE_FACTOR).toBe(0.25);
    expect(effectivePacingRate(pacing({ paused: true, rateBpm: 80 }))).toBe(20);
  });
});

describe("isPacingCaptured", () => {
  it("captures when the current reaches the threshold and the rate is above the intrinsic rate", () => {
    expect(isPacingCaptured(paced(), 80)).toBe(true);
  });

  it("does not capture before any pacing report", () => {
    expect(isPacingCaptured(sinusPatient(), 80)).toBe(false);
  });

  it("does not capture without therapy pads, whatever the current", () => {
    const state: PatientState = {
      ...paced({ currentMa: 200 }),
      attachments: { ...sinusPatient().attachments, pads: false },
    };

    expect(isPacingCaptured(state, 80)).toBe(false);
  });

  it("does not capture while pacing is off", () => {
    expect(isPacingCaptured(paced({ on: false }), 80)).toBe(false);
  });

  it("captures at the capture threshold and not one milliampere below", () => {
    expect(isPacingCaptured(paced({ currentMa: 70 }), 80)).toBe(true);
    expect(isPacingCaptured(paced({ currentMa: 69 }), 80)).toBe(false);
  });

  it("captures at a current of 0 when the threshold is 0", () => {
    const state: PatientState = {
      ...paced({ currentMa: 0 }),
      pacingResponse: { ...sinusPatient().pacingResponse, captureThresholdMa: 0 },
    };

    expect(isPacingCaptured(state, 80)).toBe(true);
  });

  it("captures only when the rate is strictly above the intrinsic rate", () => {
    expect(isPacingCaptured(paced({ rateBpm: 81 }), 80)).toBe(true);
    expect(isPacingCaptured(paced({ rateBpm: 80 }), 80)).toBe(false);
    expect(isPacingCaptured(paced({ rateBpm: 79 }), 80)).toBe(false);
  });

  it("compares the reduced rate while paused", () => {
    expect(isPacingCaptured(paced({ rateBpm: 160, paused: true }), 30)).toBe(true);
    expect(isPacingCaptured(paced({ rateBpm: 160, paused: true }), 40)).toBe(false);
  });
});

describe("isPulsePresent", () => {
  it("needs a perfusing rhythm and a systolic pressure at the threshold", () => {
    const state = sinusPatient();

    expect(isPulsePresent(state, 50, false)).toBe(true);
    expect(isPulsePresent(state, 49, false)).toBe(false);
    expect(isPulsePresent(state, 250, false)).toBe(true);
  });

  it("is absent for a non-perfusing rhythm whatever the pressure", () => {
    const state: PatientState = {
      ...sinusPatient(),
      rhythm: { ...sinusPatient().rhythm, category: "nonPerfusing" },
    };

    expect(isPulsePresent(state, 120, false)).toBe(false);
  });

  it("uses the threshold of the state", () => {
    const state: PatientState = { ...sinusPatient(), pulseThresholdMmHg: 70 };

    expect(isPulsePresent(state, 70, false)).toBe(true);
    expect(isPulsePresent(state, 69, false)).toBe(false);
  });

  it("keeps the pulse when pacing captures mechanically", () => {
    expect(isPulsePresent(sinusPatient(), 120, true)).toBe(true);
  });

  it("has no pulse when pacing captures only electrically", () => {
    const state: PatientState = {
      ...sinusPatient(),
      pacingResponse: { ...sinusPatient().pacingResponse, mechanicalCapture: false },
    };

    expect(isPulsePresent(state, 120, true)).toBe(false);
    expect(isPulsePresent(state, 120, false)).toBe(true);
  });
});

describe("isPulsePresent forced measurement", () => {
  function forced(overrides: Partial<PatientState> = {}): PatientState {
    const state = sinusPatient();
    return { ...state, flags: { ...state.flags, forceMeasurable: true }, ...overrides };
  }

  it("VO-01 gives a perfusing rhythm a pulse below the threshold when forced", () => {
    expect(isPulsePresent(forced(), 40, false)).toBe(true);
    expect(isPulsePresent(forced(), 0, false)).toBe(true);
  });

  it("VO-01 gives no pulse below the threshold when not forced", () => {
    expect(isPulsePresent(sinusPatient(), 40, false)).toBe(false);
  });

  it("VO-01 has no effect on a non-perfusing rhythm", () => {
    const state = forced({ rhythm: { ...sinusPatient().rhythm, category: "nonPerfusing" } });

    expect(isPulsePresent(state, 120, false)).toBe(false);
    expect(isPulsePresent(state, 0, false)).toBe(false);
  });

  it("VO-01 gives no pulse for electrical capture without mechanical capture, even when forced", () => {
    const state = forced({
      pacingResponse: { ...sinusPatient().pacingResponse, mechanicalCapture: false },
    });

    expect(isPulsePresent(state, 40, true)).toBe(false);
  });
});

describe("isPulsePresent while pacing captures (PM-03)", () => {
  function nonPerfusing(overrides: Partial<PatientState> = {}): PatientState {
    return {
      ...sinusPatient(),
      rhythm: { ...sinusPatient().rhythm, category: "nonPerfusing" },
      arrestMechanicalCapture: true,
      ...overrides,
    };
  }

  it("PM-03 gives a PEA with capture switched on a pulse when the paced systolic reaches the threshold", () => {
    expect(isPulsePresent(nonPerfusing(), 90, true)).toBe(true);
    expect(isPulsePresent(nonPerfusing(), 50, true)).toBe(true);
    expect(isPulsePresent(nonPerfusing(), 49, true)).toBe(false);
  });

  it("PM-03 gives a captured heart without mechanical capture no pulse, whatever the rhythm", () => {
    const response = { ...sinusPatient().pacingResponse, mechanicalCapture: false };

    expect(isPulsePresent({ ...sinusPatient(), pacingResponse: response }, 120, true)).toBe(false);
    expect(isPulsePresent(nonPerfusing({ arrestMechanicalCapture: false }), 120, true)).toBe(false);
  });

  it("PM-03 lets a forced measurement change nothing while pacing captures", () => {
    const flags = { ...sinusPatient().flags, forceMeasurable: true };

    expect(isPulsePresent(nonPerfusing({ flags }), 40, true)).toBe(false);
    expect(isPulsePresent({ ...sinusPatient(), flags }, 40, true)).toBe(false);
    expect(isPulsePresent({ ...sinusPatient(), flags }, 40, false)).toBe(true);
  });
});

describe("usesPacedVitals and withPacedVitals (PM-03)", () => {
  it("PM-03 applies the paced vitals only for a captured heart with mechanical capture", () => {
    const electrical = {
      ...sinusPatient(),
      pacingResponse: { ...sinusPatient().pacingResponse, mechanicalCapture: false },
    };

    expect(usesPacedVitals(sinusPatient(), true)).toBe(true);
    expect(usesPacedVitals(sinusPatient(), false)).toBe(false);
    expect(usesPacedVitals(electrical, true)).toBe(false);
  });

  it("PM-03 replaces SpO2 and the blood pressure and derives the mean as round((systolic + 2 * diastolic) / 3)", () => {
    const paced = withPacedVitals(normalVitals(), { systolic: 100, diastolic: 61, spo2: 91 });

    expect(paced).toEqual({
      ...normalVitals(),
      spo2: 91,
      systolic: 100,
      diastolic: 61,
      mean: 74,
    });
  });
});

describe("cprEtco2", () => {
  it("is 10 + 10 * quality mmHg", () => {
    expect(CPR_ETCO2_BASE_MMHG).toBe(10);
    expect(CPR_ETCO2_SPAN_MMHG).toBe(10);
    expect(cprEtco2(0)).toBe(10);
    expect(cprEtco2(0.5)).toBe(15);
    expect(cprEtco2(1)).toBe(20);
  });
});

describe("a stopped pause of the pacer (CP-08)", () => {
  it("CP-08 delivers no pulse while paused with the pause kind stopped", () => {
    expect(isPacingStopped(pacing({ paused: true, pauseKind: "stopped" }))).toBe(true);
    expect(effectivePacingRate(pacing({ paused: true, pauseKind: "stopped", rateBpm: 300 }))).toBe(
      0,
    );
  });

  it("CP-08 keeps a quarter of the rate for the pause kind quarterRate and for a pause without a kind", () => {
    expect(isPacingStopped(pacing({ paused: true, pauseKind: "quarterRate" }))).toBe(false);
    expect(isPacingStopped(pacing({ paused: true }))).toBe(false);
    expect(
      effectivePacingRate(pacing({ paused: true, pauseKind: "quarterRate", rateBpm: 80 })),
    ).toBe(20);
  });

  it("CP-08 is not stopped while running, whatever the pause kind says", () => {
    expect(isPacingStopped(pacing({ paused: false, pauseKind: "stopped" }))).toBe(false);
    expect(effectivePacingRate(pacing({ paused: false, pauseKind: "stopped" }))).toBe(90);
  });

  it("C3-PAC-099 CP-08 does not capture while paused and stopped, the patient keeps its own rhythm", () => {
    expect(isPacingCaptured(paced({ paused: true, pauseKind: "stopped", rateBpm: 300 }), 80)).toBe(
      false,
    );
  });

  it("CP-08 still captures with a quarter-rate pause when a quarter of the rate is above the intrinsic rate", () => {
    const quarter = paced({ paused: true, pauseKind: "quarterRate", rateBpm: 300 });
    const unspecified = paced({ paused: true, rateBpm: 300 });

    expect(isPacingCaptured(quarter, 74)).toBe(true);
    expect(isPacingCaptured(unspecified, 74)).toBe(true);
    expect(isPacingCaptured(quarter, 75)).toBe(false);
    expect(isPacingCaptured(unspecified, 75)).toBe(false);
  });

  it("CP-08 captures again as soon as the pause ends", () => {
    expect(isPacingCaptured(paced({ paused: false, pauseKind: "stopped" }), 80)).toBe(true);
  });

  it("CP-08 captures at the rate of 300 per minute and not at the intrinsic rate of 300", () => {
    expect(isPacingCaptured(paced({ rateBpm: 300 }), 299)).toBe(true);
    expect(isPacingCaptured(paced({ rateBpm: 300 }), 300)).toBe(false);
  });
});
