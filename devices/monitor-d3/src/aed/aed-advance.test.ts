import { describe, expect, it } from "vitest";

import {
  ASYSTOLE,
  VENTRICULAR_FIBRILLATION,
  patientWith,
} from "../monitoring/patient.test-support.js";
import { advanceTherapy, MAX_DUE_EVENTS, therapyDeadline } from "../therapy/therapy-advance.js";
import { FRESH_THERAPY } from "../therapy/therapy-model.js";
import { INPUT } from "../therapy/therapy.test-support.js";
import { aedDuesOf, handleAedCharge, handleAedDue } from "./aed-advance.js";
import { ANALYSIS_MS } from "./aed-model.js";
import { enterAed } from "./aed-step.js";

import type { TherapyInput, TherapyState } from "../therapy/therapy-model.js";
import type { AedDue } from "./aed-advance.js";

/** An input with a patient in VF, the pads on. */
const VF_INPUT: TherapyInput = {
  ...INPUT,
  patient: patientWith({
    attachments: { pads: true },
    rhythm: VENTRICULAR_FIBRILLATION,
    flags: { pulsePresent: false },
  }),
};

/** The input with a patient in asystole. */
const ASYSTOLE_INPUT: TherapyInput = {
  ...INPUT,
  patient: patientWith({
    attachments: { pads: true },
    rhythm: ASYSTOLE,
    flags: { pulsePresent: false },
  }),
};

/** The therapy of a device that has just entered AED mode at a time. */
function atEntry(input: TherapyInput, nowMs = 0): TherapyState {
  return enterAed(FRESH_THERAPY, input, nowMs).state;
}

describe("MonitorD3 AED timers", () => {
  it("D3-AED-033 the timers of a state: the analysis has its end, the waiting states the repeat, the CPR status three", () => {
    expect(aedDuesOf(undefined)).toEqual([]);
    expect(aedDuesOf(atEntry(VF_INPUT).aed)).toEqual([{ kind: "aedEnd", atMs: ANALYSIS_MS }]);
    expect(aedDuesOf(atEntry({ ...VF_INPUT, therapyCable: false }).aed)).toEqual([
      { kind: "aedVoice", atMs: 30_000 },
    ]);
    expect(
      aedDuesOf(atEntry({ ...VF_INPUT, aed: { ...INPUT.aed, initialCprTimeS: 30 } }).aed),
    ).toEqual([
      { kind: "aedEnd", atMs: 30_000 },
      { kind: "aedMetronome", atMs: 3000 },
    ]);
  });

  it("D3-AED-107 every handled timer moves its due time forward or ends it: a loop over due events always makes progress", () => {
    const states: readonly TherapyState[] = [
      atEntry(VF_INPUT),
      atEntry({ ...VF_INPUT, therapyCable: false }),
      atEntry({ ...VF_INPUT, aed: { ...INPUT.aed, initialCprTimeS: 60 } }),
      atEntry({ ...ASYSTOLE_INPUT, aed: { ...INPUT.aed, nsaAction: "monitor" } }),
    ];
    for (const initial of states) {
      let state = initial;
      let input = initial.aed?.phase === "analyzing" ? VF_INPUT : INPUT;
      for (let count = 0; count < 40; count += 1) {
        const dues: readonly AedDue[] = aedDuesOf(state.aed);
        const earliest = dues.reduce<AedDue | undefined>(
          (best, due) => (best === undefined || due.atMs < best.atMs ? due : best),
          undefined,
        );
        if (earliest === undefined) {
          break;
        }
        const next = handleAedDue(state, input, earliest);
        const after = aedDuesOf(next.state.aed).filter((due) => due.kind === earliest.kind);
        expect(
          after.every((due) => due.atMs > earliest.atMs),
          `${earliest.kind} of ${state.aed?.phase ?? "none"}`,
        ).toBe(true);
        state = next.state;
        input = state.aed?.phase === "analyzing" ? VF_INPUT : input;
      }
    }
  });

  it("D3-AED-107 a clock that jumps far ahead is handled in bounded steps: every call ends, and the deadline moves ahead until it lies in the future", () => {
    let state = atEntry(VF_INPUT);
    const nowMs = 10 * 3_600_000;
    let calls = 0;
    for (; calls < 200; calls += 1) {
      const deadline = therapyDeadline(state);
      if (deadline === undefined || deadline > nowMs) {
        break;
      }
      const step = advanceTherapy(state, VF_INPUT, nowMs);
      expect(step.effects.length).toBeLessThan(MAX_DUE_EVENTS * 8);
      expect(therapyDeadline(step.state) ?? Number.POSITIVE_INFINITY).toBeGreaterThan(deadline);
      state = step.state;
    }
    expect(calls).toBeLessThan(200);
    expect(therapyDeadline(state) ?? Number.POSITIVE_INFINITY).toBeGreaterThan(nowMs);
  });

  it("D3-AED-107 the time of an event is its own due time, not the time of the call: the next state starts where the previous one ended", () => {
    const state = atEntry(VF_INPUT, 1000);
    const step = advanceTherapy(state, VF_INPUT, 1000 + 6000 + 2600 + 1);
    expect(step.state.aed?.phase).toBe("charging");
    expect(step.state.charge?.startedAtMs).toBe(1000 + 6000 + 2600);
  });

  it("D3-AED-045 the charge of the owner aed that meets its auto disarm without an AED state is removed and nothing else follows", () => {
    const charged = advanceTherapy(atEntry(VF_INPUT), VF_INPUT, 6000 + 2600 + 2900);
    expect(charged.state.aed?.phase).toBe("charged");
    const orphan: TherapyState = { ...charged.state, aed: undefined };
    const step = handleAedCharge(orphan, 6000 + 2600 + 2900 + 30_000);
    expect(step.state.charge).toBeUndefined();
    expect(step.effects).toEqual([{ kind: "stopTone", tone: "tone-charge-done" }]);
    expect(handleAedCharge({ ...FRESH_THERAPY }, 0)).toEqual({ state: FRESH_THERAPY, effects: [] });
  });

  it("D3-AED-107 an AED timer without an AED state does nothing", () => {
    expect(handleAedDue(FRESH_THERAPY, INPUT, { kind: "aedEnd", atMs: 0 })).toEqual({
      state: FRESH_THERAPY,
      effects: [],
    });
  });
});
