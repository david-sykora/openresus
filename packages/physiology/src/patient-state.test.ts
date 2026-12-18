import { describe, expect, it } from "vitest";

import { deepFreeze, patientStateInit, sinusDefinition } from "./fixtures.test-support.js";
import {
  DEFAULT_CPR_QUALITY,
  DEFAULT_PULSE_THRESHOLD_MMHG,
  createPatientState,
} from "./patient-state.js";
import { PhysiologyError } from "./physiology-error.js";
import { createSnapshot } from "./snapshot.js";
import { evaluateVitalTargets } from "./vital-values.js";

describe("createPatientState", () => {
  it("starts with the rhythm of the catalogue entry and the given seed", () => {
    const state = createPatientState(patientStateInit());

    expect(state.rhythm.id).toBe("sinus");
    expect(state.rhythm.rateBpm).toBe(80);
    expect(state.rhythm.seed).toBe(1_234_567_890);
    expect(state.rhythm.startedAtMs).toBe(0);
  });

  it("holds every starting vital as a steady target", () => {
    const init = { ...patientStateInit(), atMs: 4_000 };
    const state = createPatientState(init);

    expect(state.vitals.hr).toEqual({
      from: 80,
      to: 80,
      startMs: 4_000,
      durationMs: 0,
      easing: "linear",
    });
    expect(evaluateVitalTargets(state.vitals, 4_000)).toEqual(init.vitals);
  });

  it("starts with no flag set, no pacing report and seq 0", () => {
    const state = createPatientState(patientStateInit());

    expect(state.flags).toEqual({
      cprInProgress: false,
      cprQuality: 0.5,
      motion: false,
      ecgNoise: false,
      forceMeasurable: false,
    });
    expect(state.pacing).toBeNull();
    expect(state.seq).toBe(0);
  });

  it("keeps attachments and the pacing response", () => {
    const init = patientStateInit();
    const state = createPatientState(init);

    expect(state.attachments).toEqual(init.attachments);
    expect(state.pacingResponse).toEqual(init.pacingResponse);
  });

  it("uses a pulse threshold of 50 mmHg unless the input gives one", () => {
    expect(DEFAULT_PULSE_THRESHOLD_MMHG).toBe(50);
    expect(createPatientState(patientStateInit()).pulseThresholdMmHg).toBe(50);
    expect(
      createPatientState({ ...patientStateInit(), pulseThresholdMmHg: 0 }).pulseThresholdMmHg,
    ).toBe(0);
  });

  it("uses a CPR quality of 0.8 unless the input gives one", () => {
    const withoutQuality = createPatientState({ ...patientStateInit(), cprQuality: undefined });

    expect(DEFAULT_CPR_QUALITY).toBe(0.8);
    expect(withoutQuality.flags.cprQuality).toBe(0.8);
    expect(createPatientState(patientStateInit()).flags.cprQuality).toBe(0.5);
    expect(createPatientState({ ...patientStateInit(), cprQuality: 0 }).flags.cprQuality).toBe(0);
    expect(createPatientState({ ...patientStateInit(), cprQuality: 1 }).flags.cprQuality).toBe(1);
  });

  it("gives an EtCO2 of 18 mmHg during CPR with the default quality", () => {
    const state = createPatientState({ ...patientStateInit(), cprQuality: undefined });
    const cpr = { ...state, flags: { ...state.flags, cprInProgress: true } };

    expect(createSnapshot(cpr, 0).vitals.etco2).toBe(18);
  });

  it("starts the rhythm with the rate and amplitude of the options", () => {
    const state = createPatientState({
      ...patientStateInit(),
      rhythm: sinusDefinition(),
      rhythmOptions: { rateBpm: 100, amplitudeMv: 3 },
    });

    expect(state.rhythm.rateBpm).toBe(100);
    expect(state.rhythm.amplitudeMv).toBe(3);
  });

  it("does not change its input", () => {
    const init = deepFreeze(patientStateInit());

    expect(() => createPatientState(init)).not.toThrow();
  });

  it("rejects a start time that is not a session time", () => {
    expect(() => createPatientState({ ...patientStateInit(), atMs: -1 })).toThrow(PhysiologyError);
  });
});
