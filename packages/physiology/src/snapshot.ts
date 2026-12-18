import type { Flags, PatientSnapshot, Vitals } from "@openresus/protocol";

import { toSessionTime } from "./context.js";
import {
  cprEtco2,
  effectivePacingRate,
  isPacingCaptured,
  isPulsePresent,
  usesPacedVitals,
  withPacedVitals,
} from "./derived-rules.js";
import { currentPacingResponse } from "./pacing-response.js";
import { evaluateVitalTargets, roundVital, roundVitals } from "./vital-values.js";

import type { PatientState } from "./patient-state.js";
import type { VitalValues } from "./vital-values.js";

/**
 * EtCO2 as the monitors show it. During CPR the compressions give `10 + 10 * cprQuality` mmHg; a
 * patient without a pulse whose own EtCO2 target is lower but above 0 (a phase that teaches a low
 * EtCO2 despite good compressions) keeps the lower value. The rule reads the end value of the
 * EtCO2 trend, so a trend towards 0 (an arrest preset with a transition) does not show its falling
 * values and then jump back to the compressions. Without CPR a patient who does not breathe
 * (`rr` 0) exhales no CO2, so EtCO2 is 0.
 */
function snapshotEtco2(state: PatientState, values: VitalValues, pulse: boolean): number {
  if (state.flags.cprInProgress) {
    const compressions = roundVital("etco2", cprEtco2(state.flags.cprQuality));
    const ownTarget = roundVital("etco2", state.vitals.etco2.to);
    return !pulse && ownTarget > 0 ? Math.min(ownTarget, compressions) : compressions;
  }
  return values.rr === 0 ? 0 : values.etco2;
}

function snapshotVitals(
  state: PatientState,
  values: VitalValues,
  captured: boolean,
  pulse: boolean,
): Vitals {
  return {
    hr:
      captured && state.pacing !== null ? Math.round(effectivePacingRate(state.pacing)) : values.hr,
    spo2: pulse ? values.spo2 : null,
    systolic: pulse ? values.systolic : null,
    diastolic: pulse ? values.diastolic : null,
    mean: pulse ? values.mean : null,
    etco2: snapshotEtco2(state, values, pulse),
    rr: values.rr,
    temperatureC: values.temperatureC,
    perfusionIndex: values.perfusionIndex,
    cohb: values.cohb,
    methb: values.methb,
  };
}

function snapshotFlags(state: PatientState, pulse: boolean, captured: boolean): Flags {
  return {
    cprInProgress: state.flags.cprInProgress,
    cprQuality: state.flags.cprQuality,
    motion: state.flags.motion,
    ecgNoise: state.flags.ecgNoise,
    forceMeasurable: state.flags.forceMeasurable,
    pulsePresent: pulse,
    pacingCaptured: captured,
  };
}

/**
 * The patient as clients see it at a session time: every vital target
 * interpolated and rounded (temperature to 0.1, the others to integers), the
 * derived rules applied and the state's `seq`.
 *
 * Derived rules: `flags.pacingCaptured` is `true` exactly when the pacing captures the heart
 * (`isPacingCaptured`); the heart rate is the pacing rate while pacing captures the
 * heart; while it also captures mechanically, SpO2, systolic, diastolic and mean
 * pressure are the paced vitals of the pacing response, and
 * the pulse is present when their systolic pressure reaches the threshold (PM-03);
 * `pacingResponse.mechanicalCapture` of the snapshot is the one the rhythm allows: never in VF,
 * polymorphic VT and pulseless VT, in asystole and PEA only when switched on (PM-03);
 * otherwise a pulse is present when the rhythm is perfusing and the systolic
 * pressure reaches the threshold or the measurement is forced (a captured heart
 * without mechanical capture has none); without a pulse SpO2 and the blood
 * pressure are `null`; while CPR is in progress EtCO2 is `10 + 10 * cprQuality` mmHg, or the lower
 * own EtCO2 target of a patient without a pulse when it is above 0, and without CPR a patient with `rr` 0
 * has EtCO2 0. The ECG pathology is the state's,
 * unchanged (PX-05), and so is the hemodynamic state (RP-05). The breath schedule (`respiration`) is the one the state holds;
 * `updateRespiration` starts a new one when breathing begins again.
 *
 * @param state - The patient state.
 * @param atMs - Session time to evaluate at, a non-negative integer in milliseconds.
 * @returns The snapshot.
 * @throws {PhysiologyError} `INVALID_TIME` when `atMs` is not a non-negative integer.
 */
export function createSnapshot(state: PatientState, atMs: number): PatientSnapshot {
  const sessionTimeMs = toSessionTime(atMs);
  const own = roundVitals(evaluateVitalTargets(state.vitals, sessionTimeMs));
  const captured = isPacingCaptured(state, own.hr);
  const pacingResponse = currentPacingResponse(state);
  const values = usesPacedVitals(state, captured)
    ? withPacedVitals(own, pacingResponse.pacedVitals)
    : own;
  const pulse = isPulsePresent(state, values.systolic, captured);
  return {
    seq: state.seq,
    sessionTimeMs,
    rhythm: state.rhythm,
    vitals: snapshotVitals(state, values, captured, pulse),
    attachments: state.attachments,
    flags: snapshotFlags(state, pulse, captured),
    pacingResponse,
    ecgPathology: state.ecgPathology,
    respiration: { seed: state.respiration.seed, startedAtMs: state.respiration.startedAtMs },
    hemodynamics: state.hemodynamics,
  };
}
