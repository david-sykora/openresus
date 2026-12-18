import { describe, expect, it } from "vitest";

import { DeviceActionSchema, EcgPathologySchema, PatientSnapshotSchema } from "@openresus/protocol";
import { pacingPulseCases } from "@openresus/protocol/testing";
import type { PacingPulseCase } from "@openresus/protocol/testing";

import { applyCommand } from "./apply-command.js";
import { applyDeviceAction } from "./apply-device-action.js";
import {
  asystoleDefinition,
  deepFreeze,
  fibrillationDefinition,
  fixtureContext,
  normalVitals,
  patientStateInit,
  sinusDefinition,
  sinusPatient,
} from "./fixtures.test-support.js";
import { createPatientState } from "./patient-state.js";
import { PhysiologyError } from "./physiology-error.js";
import { createSnapshot } from "./snapshot.js";
import { retarget } from "./vital-target.js";

import type { PacingDemand, PatientState } from "./patient-state.js";
import type { VitalValues } from "./vital-values.js";

function stateWith(vitals: Partial<VitalValues>, atMs = 0): PatientState {
  return createPatientState({
    ...patientStateInit(),
    atMs,
    vitals: { ...normalVitals(), ...vitals },
  });
}

function withPacing(state: PatientState, overrides: Partial<PacingDemand> = {}): PatientState {
  return {
    ...state,
    pacing: { on: true, rateBpm: 100, currentMa: 80, paused: false, updatedAtMs: 0, ...overrides },
  };
}

describe("createSnapshot", () => {
  it("describes the patient with the schema of the protocol", () => {
    const snapshot = createSnapshot(sinusPatient(), 12_500);

    expect(PatientSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.sessionTimeMs).toBe(12_500);
    expect(snapshot.seq).toBe(0);
    expect(snapshot.rhythm.id).toBe("sinus");
    expect(snapshot.vitals.hr).toBe(80);
    expect(snapshot.vitals.temperatureC).toBe(36.8);
    expect(snapshot.attachments.pads).toBe(true);
    expect(snapshot.flags).toEqual({
      cprInProgress: false,
      cprQuality: 0.5,
      motion: false,
      ecgNoise: false,
      forceMeasurable: false,
      pulsePresent: true,
      pacingCaptured: false,
    });
    expect(snapshot.pacingResponse).toEqual({
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    });
  });

  it("carries the seq of the state", () => {
    expect(createSnapshot({ ...sinusPatient(), seq: 41 }, 0).seq).toBe(41);
  });

  it("evaluates a trend at the requested time", () => {
    const base = sinusPatient();
    const state: PatientState = {
      ...base,
      vitals: {
        ...base.vitals,
        hr: retarget(base.vitals.hr, 120, { startMs: 1_000, durationMs: 4_000, easing: "linear" }),
      },
    };

    expect(createSnapshot(state, 999).vitals.hr).toBe(80);
    expect(createSnapshot(state, 3_000).vitals.hr).toBe(100);
    expect(createSnapshot(state, 5_000).vitals.hr).toBe(120);
  });

  it("jumps when the duration is 0", () => {
    const base = sinusPatient();
    const state: PatientState = {
      ...base,
      vitals: {
        ...base.vitals,
        spo2: retarget(base.vitals.spo2, 70, { startMs: 1_000, durationMs: 0, easing: "linear" }),
      },
    };

    expect(createSnapshot(state, 1_000).vitals.spo2).toBe(70);
  });

  it("rounds temperature to 0.1, perfusion index to 0.01, MetHb to 0.1 and the others to integers", () => {
    const snapshot = createSnapshot(
      stateWith({
        temperatureC: 36.84,
        hr: 79.5,
        spo2: 97.4,
        perfusionIndex: 4.234,
        methb: 0.46,
        cohb: 1.6,
      }),
      0,
    );

    expect(snapshot.vitals.temperatureC).toBe(36.8);
    expect(snapshot.vitals.hr).toBe(80);
    expect(snapshot.vitals.spo2).toBe(97);
    expect(snapshot.vitals.perfusionIndex).toBe(4.23);
    expect(snapshot.vitals.methb).toBe(0.5);
    expect(snapshot.vitals.cohb).toBe(2);
  });

  it("accepts session time 0 and rejects a time that is not a session time", () => {
    expect(createSnapshot(sinusPatient(), 0).sessionTimeMs).toBe(0);
    expect(() => createSnapshot(sinusPatient(), -1)).toThrow(PhysiologyError);
    expect(() => createSnapshot(sinusPatient(), 0.5)).toThrow(PhysiologyError);
  });

  it("does not change the state", () => {
    const state = deepFreeze(sinusPatient());

    expect(() => createSnapshot(state, 5_000)).not.toThrow();
  });
});

describe("createSnapshot derived rules", () => {
  it("has a pulse at the threshold of 50 mmHg and none one below", () => {
    expect(createSnapshot(stateWith({ systolic: 50 }), 0).flags.pulsePresent).toBe(true);
    expect(createSnapshot(stateWith({ systolic: 49 }), 0).flags.pulsePresent).toBe(false);
  });

  it("shows no SpO2 and no blood pressure without a pulse", () => {
    const vitals = createSnapshot(stateWith({ systolic: 49 }), 0).vitals;

    expect(vitals.spo2).toBeNull();
    expect(vitals.systolic).toBeNull();
    expect(vitals.diastolic).toBeNull();
    expect(vitals.mean).toBeNull();
    expect(vitals.hr).toBe(80);
    expect(vitals.rr).toBe(16);
    expect(vitals.etco2).toBe(38);
  });

  it("shows no SpO2 and no blood pressure for a non-perfusing rhythm", () => {
    const base = sinusPatient();
    const state: PatientState = { ...base, rhythm: { ...base.rhythm, category: "nonPerfusing" } };
    const snapshot = createSnapshot(state, 0);

    expect(snapshot.flags.pulsePresent).toBe(false);
    expect(snapshot.vitals.spo2).toBeNull();
    expect(snapshot.vitals.systolic).toBeNull();
  });

  it("decides the pulse from the rounded systolic pressure", () => {
    expect(createSnapshot(stateWith({ systolic: 49.6 }), 0).flags.pulsePresent).toBe(true);
    expect(createSnapshot(stateWith({ systolic: 49.4 }), 0).flags.pulsePresent).toBe(false);
  });

  it("uses the pulse threshold of the state", () => {
    const state: PatientState = { ...stateWith({ systolic: 60 }), pulseThresholdMmHg: 70 };

    expect(createSnapshot(state, 0).flags.pulsePresent).toBe(false);
  });

  it("VO-01 shows SpO2, blood pressure and the flag of a forced perfusing patient below the threshold", () => {
    const base = stateWith({ systolic: 40, diastolic: 20 });
    const state: PatientState = { ...base, flags: { ...base.flags, forceMeasurable: true } };
    const snapshot = createSnapshot(state, 0);

    expect(snapshot.flags).toMatchObject({ forceMeasurable: true, pulsePresent: true });
    expect(snapshot.vitals).toMatchObject({ spo2: 98, systolic: 40, diastolic: 20 });
    expect(snapshot.vitals.mean).not.toBeNull();
    expect(PatientSnapshotSchema.safeParse(snapshot).success).toBe(true);
  });

  it("VO-01 shows no values when the measurement is not forced", () => {
    const snapshot = createSnapshot(stateWith({ systolic: 40 }), 0);

    expect(snapshot.flags).toMatchObject({ forceMeasurable: false, pulsePresent: false });
    expect(snapshot.vitals).toMatchObject({ spo2: null, systolic: null });
  });

  it("VO-01 keeps SpO2 and blood pressure null for a forced non-perfusing rhythm", () => {
    const base = stateWith({ systolic: 120 });
    const state: PatientState = {
      ...base,
      rhythm: { ...base.rhythm, category: "nonPerfusing" },
      flags: { ...base.flags, forceMeasurable: true },
    };
    const snapshot = createSnapshot(state, 0);

    expect(snapshot.flags).toMatchObject({ forceMeasurable: true, pulsePresent: false });
    expect(snapshot.vitals).toMatchObject({ spo2: null, systolic: null });
  });

  it("sets EtCO2 to 10 + 10 * quality mmHg while CPR is in progress", () => {
    for (const [cprQuality, etco2] of [
      [0, 10],
      [0.25, 13],
      [0.5, 15],
      [1, 20],
    ] as const) {
      const state: PatientState = {
        ...sinusPatient(),
        flags: { ...sinusPatient().flags, cprInProgress: true, cprQuality },
      };
      const snapshot = createSnapshot(state, 0);

      expect(snapshot.vitals.etco2).toBe(etco2);
      expect(snapshot.flags.cprInProgress).toBe(true);
    }
  });

  it("keeps the EtCO2 target when CPR is not in progress", () => {
    const state: PatientState = {
      ...sinusPatient(),
      flags: { ...sinusPatient().flags, cprQuality: 1 },
    };

    expect(createSnapshot(state, 0).vitals.etco2).toBe(38);
  });

  it("sets EtCO2 during CPR also when there is no pulse", () => {
    const state: PatientState = {
      ...stateWith({ systolic: 0 }),
      flags: {
        cprInProgress: true,
        cprQuality: 0.5,
        motion: false,
        ecgNoise: false,
        forceMeasurable: false,
      },
    };
    const snapshot = createSnapshot(state, 0);

    expect(snapshot.vitals.etco2).toBe(15);
    expect(snapshot.vitals.systolic).toBeNull();
  });
});

describe("createSnapshot EtCO2 without breathing and during CPR", () => {
  function pulseless(vitals: Partial<VitalValues>, cprQuality: number): PatientState {
    const base = stateWith({ systolic: 0, ...vitals });
    return {
      ...base,
      rhythm: { ...base.rhythm, category: "nonPerfusing" },
      flags: { ...base.flags, cprInProgress: true, cprQuality },
    };
  }

  it("shows EtCO2 0 for a patient with a pulse who does not breathe", () => {
    const snapshot = createSnapshot(stateWith({ etco2: 38, rr: 0 }), 0);

    expect(snapshot.flags.pulsePresent).toBe(true);
    expect(snapshot.vitals).toMatchObject({ rr: 0, etco2: 0 });
  });

  it("keeps the EtCO2 target while the patient breathes", () => {
    expect(createSnapshot(stateWith({ etco2: 38, rr: 1 }), 0).vitals.etco2).toBe(38);
  });

  it("shows the EtCO2 of the compressions during CPR also when the patient does not breathe", () => {
    const state: PatientState = {
      ...stateWith({ etco2: 38, rr: 0 }),
      flags: { ...stateWith({}).flags, cprInProgress: true, cprQuality: 0.8 },
    };

    expect(createSnapshot(state, 0).vitals.etco2).toBe(18);
  });

  it("keeps a lower EtCO2 a phase set for an arrest during CPR (low EtCO2 despite good compressions)", () => {
    expect(createSnapshot(pulseless({ etco2: 10, rr: 0 }, 0.8), 0).vitals.etco2).toBe(10);
    expect(createSnapshot(pulseless({ etco2: 12, rr: 0 }, 0.8), 0).vitals.etco2).toBe(12);
  });

  it("follows the end value of an EtCO2 trend, not the value in the middle of it", () => {
    const falling = pulseless({ etco2: 38, rr: 0 }, 0.8);
    const toZero: PatientState = {
      ...falling,
      vitals: {
        ...falling.vitals,
        etco2: { from: 38, to: 0, startMs: 0, durationMs: 20_000, easing: "linear" },
      },
    };
    for (const atMs of [0, 10_000, 15_000, 19_000, 20_000, 30_000]) {
      expect(createSnapshot(toZero, atMs).vitals.etco2).toBe(18);
    }
    const toLow: PatientState = {
      ...falling,
      vitals: {
        ...falling.vitals,
        etco2: { from: 38, to: 10, startMs: 0, durationMs: 20_000, easing: "linear" },
      },
    };
    expect(createSnapshot(toLow, 0).vitals.etco2).toBe(10);
    expect(createSnapshot(toLow, 10_000).vitals.etco2).toBe(10);
  });

  it("never shows more than the compressions give during CPR without a pulse", () => {
    expect(createSnapshot(pulseless({ etco2: 38, rr: 0 }, 0.8), 0).vitals.etco2).toBe(18);
    expect(createSnapshot(pulseless({ etco2: 0, rr: 0 }, 0.8), 0).vitals.etco2).toBe(18);
  });
});

describe("createSnapshot pacing", () => {
  it("shows the pacing rate as heart rate while pacing captures the heart", () => {
    const snapshot = createSnapshot(withPacing(sinusPatient()), 0);

    expect(snapshot.vitals.hr).toBe(100);
    expect(snapshot.flags.pulsePresent).toBe(true);
    expect(snapshot.vitals).toMatchObject({ spo2: 94, systolic: 90, diastolic: 55, mean: 67 });
  });

  it("keeps the intrinsic heart rate below the capture threshold", () => {
    expect(createSnapshot(withPacing(sinusPatient(), { currentMa: 69 }), 0).vitals.hr).toBe(80);
  });

  it("keeps the intrinsic heart rate when the pacing rate is not above it", () => {
    expect(createSnapshot(withPacing(sinusPatient(), { rateBpm: 80 }), 0).vitals.hr).toBe(80);
  });

  it("keeps the intrinsic heart rate and the pulse rules without therapy pads", () => {
    const base = withPacing(sinusPatient());
    const state: PatientState = {
      ...base,
      attachments: { ...base.attachments, pads: false },
      pacingResponse: { ...base.pacingResponse, mechanicalCapture: false },
    };
    const snapshot = createSnapshot(state, 0);

    expect(snapshot.vitals.hr).toBe(80);
    expect(snapshot.flags.pulsePresent).toBe(true);
  });

  it("keeps the intrinsic heart rate when pacing is off", () => {
    expect(createSnapshot(withPacing(sinusPatient(), { on: false }), 0).vitals.hr).toBe(80);
  });

  it("shows the reduced rate while paused and capturing", () => {
    const state = withPacing(stateWith({ hr: 20 }), { rateBpm: 170, paused: true });

    expect(createSnapshot(state, 0).vitals.hr).toBe(43);
  });

  it("follows a trend of the intrinsic rate across the pacing rate", () => {
    const base = withPacing(sinusPatient(), { rateBpm: 90 });
    const state: PatientState = {
      ...base,
      vitals: {
        ...base.vitals,
        hr: retarget(base.vitals.hr, 120, { startMs: 0, durationMs: 4_000, easing: "linear" }),
      },
    };

    expect(createSnapshot(state, 0).vitals.hr).toBe(90);
    expect(createSnapshot(state, 4_000).vitals.hr).toBe(120);
  });

  it("gives no pulse when pacing captures only electrically", () => {
    const base = withPacing(sinusPatient());
    const state: PatientState = {
      ...base,
      pacingResponse: { ...base.pacingResponse, mechanicalCapture: false },
    };
    const snapshot = createSnapshot(state, 0);

    expect(snapshot.vitals.hr).toBe(100);
    expect(snapshot.flags.pulsePresent).toBe(false);
    expect(snapshot.vitals.spo2).toBeNull();
    expect(snapshot.vitals.systolic).toBeNull();
  });

  it("PM-03 gives a paced PEA the pulse and the paced numbers when capture is switched on", () => {
    const base = withPacing(sinusPatient());
    const state: PatientState = {
      ...base,
      rhythm: { ...base.rhythm, category: "nonPerfusing" },
      arrestMechanicalCapture: true,
    };
    const snapshot = createSnapshot(state, 0);

    expect(snapshot.vitals.hr).toBe(100);
    expect(snapshot.flags.pulsePresent).toBe(true);
    expect(snapshot.vitals).toMatchObject({ spo2: 94, systolic: 90, diastolic: 55, mean: 67 });
  });
});

/** The patient of a case: the rhythm and its own vitals, which differ from the paced ones. */
function patientOfCase(pulseCase: PacingPulseCase): PatientState {
  const rhythms = {
    asystole: {
      definition: asystoleDefinition(),
      vitals: { hr: 0, spo2: 0, systolic: 0, diastolic: 0, mean: 0 },
    },
    pea: {
      definition: { ...sinusDefinition(), category: "nonPerfusing" as const },
      vitals: { hr: 50, spo2: 0, systolic: 0, diastolic: 0, mean: 0 },
    },
    fibrillation: {
      definition: fibrillationDefinition(),
      vitals: { hr: 0, spo2: 0, systolic: 0, diastolic: 0, mean: 0 },
    },
    sinusBradycardia: {
      definition: sinusDefinition(),
      vitals: { hr: 40, spo2: 97, systolic: 100, diastolic: 60, mean: 73 },
    },
  } as const;
  const { definition, vitals } = rhythms[pulseCase.rhythm];
  const state = createPatientState({
    ...patientStateInit(),
    rhythm: definition,
    vitals: { ...normalVitals(), ...vitals },
    pacingResponse: pulseCase.pacingResponse,
  });
  const { context } = fixtureContext();
  const switched = pulseCase.switchedOn
    ? applyCommand(state, { type: "setPacingResponse", mechanicalCapture: true }, context)
    : state;
  return applyDeviceAction(
    switched,
    DeviceActionSchema.parse({
      type: "pacingChanged",
      on: true,
      rateBpm: pulseCase.pacing.rateBpm,
      currentMa: pulseCase.pacing.currentMa,
      mode: "demand",
      paused: false,
      at: 0,
    }),
    context,
  );
}

describe("createSnapshot flags.pacingCaptured", () => {
  it("is true when pacing captures the heart, also without a pulse", () => {
    const base = withPacing(sinusPatient());
    const electricalOnly: PatientState = {
      ...base,
      pacingResponse: { ...base.pacingResponse, mechanicalCapture: false },
    };

    expect(createSnapshot(base, 0).flags.pacingCaptured).toBe(true);
    expect(createSnapshot(electricalOnly, 0).flags).toMatchObject({
      pacingCaptured: true,
      pulsePresent: false,
    });
  });

  it("is false below the capture threshold and true at it", () => {
    expect(
      createSnapshot(withPacing(sinusPatient(), { currentMa: 69 }), 0).flags.pacingCaptured,
    ).toBe(false);
    expect(
      createSnapshot(withPacing(sinusPatient(), { currentMa: 70 }), 0).flags.pacingCaptured,
    ).toBe(true);
  });

  it("is false when the effective rate is not above the intrinsic rate", () => {
    expect(
      createSnapshot(withPacing(sinusPatient(), { rateBpm: 80 }), 0).flags.pacingCaptured,
    ).toBe(false);
    expect(
      createSnapshot(withPacing(sinusPatient(), { rateBpm: 81 }), 0).flags.pacingCaptured,
    ).toBe(true);
  });

  it("is false when pacing is off or the pads are off", () => {
    const base = withPacing(sinusPatient());

    expect(createSnapshot(withPacing(sinusPatient(), { on: false }), 0).flags.pacingCaptured).toBe(
      false,
    );
    expect(
      createSnapshot({ ...base, attachments: { ...base.attachments, pads: false } }, 0).flags
        .pacingCaptured,
    ).toBe(false);
    expect(createSnapshot(sinusPatient(), 0).flags.pacingCaptured).toBe(false);
  });

  it("follows the quarter rate while paused", () => {
    const slow = withPacing(stateWith({ hr: 20 }), { rateBpm: 170, paused: true });
    const normal = withPacing(sinusPatient(), { rateBpm: 170, paused: true });

    expect(createSnapshot(slow, 0).flags.pacingCaptured).toBe(true);
    expect(createSnapshot(normal, 0).flags.pacingCaptured).toBe(false);
  });
});

describe("createSnapshot pacing pulse cases (PM-04)", () => {
  it.each(pacingPulseCases().map((pulseCase) => [pulseCase.name, pulseCase] as const))(
    "PM-04 %s: the snapshot has the pulse flag and the numbers of the table",
    (_name, pulseCase) => {
      const snapshot = createSnapshot(patientOfCase(pulseCase), 0);
      const { expected } = pulseCase;

      expect(snapshot.vitals.hr).toBe(pulseCase.pacing.rateBpm);
      expect(snapshot.flags.pulsePresent).toBe(expected.pulsePresent);
      expect(snapshot.vitals).toMatchObject({
        spo2: expected.spo2,
        systolic: expected.systolic,
        diastolic: expected.diastolic,
        mean: expected.mean,
      });
      expect(PatientSnapshotSchema.safeParse(snapshot).success).toBe(true);
    },
  );
});

describe("createSnapshot paced vitals (PM-03)", () => {
  function pacedPatient(changes: Partial<PatientState> = {}): PatientState {
    return withPacing({ ...sinusPatient(), ...changes });
  }

  it("PM-03 shows the intrinsic vitals again when pacing stops capturing", () => {
    const captured = createSnapshot(pacedPatient(), 0);
    const off = createSnapshot(withPacing(sinusPatient(), { on: false }), 0);

    expect(captured.vitals).toMatchObject({ spo2: 94, systolic: 90, diastolic: 55, mean: 67 });
    expect(off.vitals).toMatchObject({ spo2: 98, systolic: 120, diastolic: 80, mean: 93 });
  });

  it("PM-03 rounds the paced vitals as a snapshot shows them and derives the mean from the rounded values", () => {
    const base = sinusPatient();
    const state = pacedPatient({
      pacingResponse: {
        ...base.pacingResponse,
        pacedVitals: { systolic: 90.4, diastolic: 55.6, spo2: 93.5 },
      },
    });

    expect(createSnapshot(state, 0).vitals).toMatchObject({
      spo2: 94,
      systolic: 90,
      diastolic: 56,
      mean: 67,
    });
  });

  it("PM-03 has the pulse at a paced systolic of exactly the threshold and not one mmHg below", () => {
    const base = sinusPatient();
    const at = (systolic: number): boolean =>
      createSnapshot(
        pacedPatient({
          pacingResponse: {
            ...base.pacingResponse,
            pacedVitals: { systolic, diastolic: 30, spo2: 90 },
          },
        }),
        0,
      ).flags.pulsePresent;

    expect(at(50)).toBe(true);
    expect(at(49)).toBe(false);
  });

  it("PM-03 uses the pulse threshold of the state", () => {
    const state = pacedPatient({ pulseThresholdMmHg: 95 });

    expect(createSnapshot(state, 0).flags.pulsePresent).toBe(false);
    expect(createSnapshot({ ...state, pulseThresholdMmHg: 90 }, 0).flags.pulsePresent).toBe(true);
  });

  it("PM-03 gives a paced systolic below the threshold no pulse even for a perfusing rhythm", () => {
    const base = sinusPatient();
    const snapshot = createSnapshot(
      pacedPatient({
        pacingResponse: {
          ...base.pacingResponse,
          pacedVitals: { systolic: 40, diastolic: 20, spo2: 90 },
        },
      }),
      0,
    );

    expect(snapshot.flags.pulsePresent).toBe(false);
    expect(snapshot.vitals).toMatchObject({
      spo2: null,
      systolic: null,
      diastolic: null,
      mean: null,
    });
  });

  it("PM-03 gives forceMeasurable no effect while the paced values apply", () => {
    const base = sinusPatient();
    const flags = { ...base.flags, forceMeasurable: true };
    const low = {
      ...base.pacingResponse,
      pacedVitals: { systolic: 40, diastolic: 20, spo2: 90 },
    };

    const forced = createSnapshot(pacedPatient({ flags, pacingResponse: low }), 0);
    const normal = createSnapshot(pacedPatient({ flags }), 0);

    expect(forced.flags).toMatchObject({ forceMeasurable: true, pulsePresent: false });
    expect(forced.vitals.systolic).toBeNull();
    expect(normal.vitals.systolic).toBe(90);
  });

  it("PM-03 keeps the other vitals while the paced values apply", () => {
    const plain = createSnapshot(sinusPatient(), 0).vitals;
    const paced = createSnapshot(pacedPatient(), 0).vitals;

    expect(paced.etco2).toBe(plain.etco2);
    expect(paced.rr).toBe(plain.rr);
    expect(paced.temperatureC).toBe(plain.temperatureC);
    expect(paced.perfusionIndex).toBe(plain.perfusionIndex);
  });

  it("PM-03 keeps the intrinsic vitals of an uncaptured heart whose patient captures mechanically", () => {
    const state = withPacing(sinusPatient(), { currentMa: 69 });

    expect(createSnapshot(state, 0).vitals).toMatchObject({ systolic: 120, spo2: 98, hr: 80 });
  });
});

describe("createSnapshot ecgPathology (PX-05)", () => {
  it("PX-05 carries the pathology of the state unchanged", () => {
    const ecgPathology = EcgPathologySchema.parse({
      preset: "stemiAnteroseptal",
      stMm: 3.5,
      stage: "evolved",
      sinceMs: 7_000,
      previous: { preset: "deWinter", stMm: 2, stage: null },
    });
    const snapshot = createSnapshot({ ...sinusPatient(), ecgPathology }, 20_000);

    expect(snapshot.ecgPathology).toEqual(ecgPathology);
    expect(snapshot.ecgPathology).toBe(ecgPathology);
    expect(PatientSnapshotSchema.safeParse(snapshot).success).toBe(true);
  });

  it("PX-05 shows no pathology for a new patient, whatever the time of the snapshot", () => {
    const snapshot = createSnapshot(sinusPatient(), 55_000);

    expect(snapshot.ecgPathology.preset).toBe("none");
    expect(snapshot.ecgPathology.sinceMs).toBe(0);
  });

  it("PX-05 a patient created with a pathology starts with it", () => {
    const ecgPathology = EcgPathologySchema.parse({
      preset: "nsteLateral",
      stMm: 1.5,
      stage: null,
      sinceMs: 0,
      previous: { preset: "none", stMm: null, stage: null },
    });
    const state = createPatientState({ ...patientStateInit(), ecgPathology });

    expect(createSnapshot(state, 0).ecgPathology).toEqual(ecgPathology);
  });
});
