import { NO_ECG_PATHOLOGY } from "@openresus/protocol";
import type {
  Attachments,
  EcgPathology,
  Hemodynamics,
  PacerPauseKind,
  PacingResponse,
  PatientRhythm,
} from "@openresus/protocol";

import { toSessionTime } from "./context.js";
import { isBreathing } from "./respiration-state.js";
import { createRhythm } from "./rhythm.js";
import { steadyTarget } from "./vital-target.js";
import { mapVitals } from "./vital-values.js";

import type { RhythmDefinition } from "./catalogue.js";
import type { RateFollow } from "./rate-follow.js";
import type { RespirationState } from "./respiration-state.js";
import type { RhythmOptions } from "./rhythm.js";
import type { VitalTargets, VitalValues } from "./vital-values.js";

/** Systolic pressure in mmHg from which a perfusing rhythm has a palpable pulse, unless a scenario says otherwise. */
export const DEFAULT_PULSE_THRESHOLD_MMHG = 50;

/**
 * Quality of the compressions (0 to 1) of a patient whose state does not give
 * one. A model default.
 */
export const DEFAULT_CPR_QUALITY = 0.8;

/** Patient flags the model stores; `pulsePresent` is derived and not stored. */
export interface StateFlags {
  /** Chest compressions are in progress. */
  readonly cprInProgress: boolean;
  /** Quality of the compressions, 0 (poor) to 1 (ideal). */
  readonly cprQuality: number;
  /** The patient is moving. */
  readonly motion: boolean;
  /** Electrical noise is present on the ECG. */
  readonly ecgNoise: boolean;
  /**
   * The instructor forces SpO2 and blood pressure to be measurable: a perfusing rhythm then has a
   * pulse whatever the systolic pressure (VO-01). Kept, but without effect, for other rhythms.
   */
  readonly forceMeasurable: boolean;
}

/** What the pacing device last reported (`pacingChanged`). */
export interface PacingDemand {
  /** Whether pacing is on. */
  readonly on: boolean;
  /** Set pacing rate in pulses per minute (ppm). */
  readonly rateBpm: number;
  /** Set pacing current in milliamperes (mA). */
  readonly currentMa: number;
  /** Whether pacing is paused (the device then paces at a reduced rate, or not at all, see `pauseKind`). */
  readonly paused: boolean;
  /**
   * What the pause does: `quarterRate` paces at a quarter of the set rate (absent means this, the
   * MonitorL15 behaviour) and `stopped` delivers no pulse (MonitorC3, CP-08).
   */
  readonly pauseKind?: PacerPauseKind;
  /** Session time of the report, in milliseconds. */
  readonly updatedAtMs: number;
}

/**
 * The internal state of the simulated patient. It is never changed in place:
 * every update returns a new state. Clients see it through `createSnapshot`.
 */
export interface PatientState {
  /** The rhythm, in the form clients receive it. */
  readonly rhythm: PatientRhythm;
  /** The rate of the rhythm moving to the heart rate over a transition, or `null` when it is not moving. */
  readonly rateFollow: RateFollow | null;
  /** The target of every numeric vital. */
  readonly vitals: VitalTargets;
  /** What is attached to the patient. */
  readonly attachments: Attachments;
  /** Patient flags. */
  readonly flags: StateFlags;
  /** How the patient responds to pacing; `currentPacingResponse` gives what the rhythm allows of it. */
  readonly pacingResponse: PacingResponse;
  /**
   * Whether the instructor switched mechanical capture on during the asystole or PEA of now
   * (PM-03). A change to another rhythm takes it back to `false`.
   */
  readonly arrestMechanicalCapture: boolean;
  /**
   * The ECG pathology of the acute coronary syndrome. A patient property: only `setEcgPathology`
   * changes it, no rhythm change does (PX-05).
   */
  readonly ecgPathology: EcgPathology;
  /**
   * The hemodynamic state the instructor set (`setHemodynamics`, RP-05): `null` until it is set and
   * again after a `setRhythm` to a rhythm that is not perfusing.
   */
  readonly hemodynamics: Hemodynamics | null;
  /** The last pacing report of the device, or `null` before any. */
  readonly pacing: PacingDemand | null;
  /** The breath schedule: stable while the patient breathes, new when breathing starts again. */
  readonly respiration: RespirationState;
  /** Systolic pressure in mmHg from which a perfusing patient has a pulse. */
  readonly pulseThresholdMmHg: number;
  /** Number of changes applied so far; the `seq` of the snapshot. */
  readonly seq: number;
}

/** Everything needed to create the first state of a patient. */
export interface PatientStateInit {
  /** Catalogue entry of the starting rhythm. */
  readonly rhythm: RhythmDefinition;
  /** Rate or amplitude that replace the defaults of the starting rhythm. */
  readonly rhythmOptions?: RhythmOptions;
  /** Seed of the waveform generation (unsigned 32-bit integer). */
  readonly seed: number;
  /**
   * Seed of the breath schedule (unsigned 32-bit integer); `seed` when absent. The schedule
   * starts at `atMs`.
   */
  readonly respirationSeed?: number;
  /** Session time at which the patient starts, in milliseconds. */
  readonly atMs: number;
  /** The vitals the patient starts with. */
  readonly vitals: VitalValues;
  /** What is attached to the patient. */
  readonly attachments: Attachments;
  /** Quality of the compressions, 0 to 1, used while CPR is in progress; {@link DEFAULT_CPR_QUALITY} when absent. */
  readonly cprQuality?: number | undefined;
  /** How the patient responds to pacing. */
  readonly pacingResponse: PacingResponse;
  /** The ECG pathology the patient starts with; `NO_ECG_PATHOLOGY` when absent. */
  readonly ecgPathology?: EcgPathology;
  /** Systolic pressure from which a perfusing patient has a pulse; {@link DEFAULT_PULSE_THRESHOLD_MMHG} when absent. */
  readonly pulseThresholdMmHg?: number;
}

/**
 * Creates the first state of a patient: every vital holds its value, no flag
 * is set, there is no ECG pathology unless the init states one, the hemodynamic state is not set, pacing has not
 * been reported, the breath schedule starts now (it is idle when the respiratory
 * rate is 0) and `seq` is 0.
 *
 * @param init - The starting values.
 * @returns The state.
 * @throws {PhysiologyError} `INVALID_TIME` when `init.atMs` is not a non-negative integer.
 */
export function createPatientState(init: PatientStateInit): PatientState {
  const atMs = toSessionTime(init.atMs);
  return {
    rhythm: createRhythm(init.rhythm, init.rhythmOptions ?? {}, init.seed, atMs),
    rateFollow: null,
    vitals: mapVitals(init.vitals, (value) => steadyTarget(value, atMs)),
    attachments: init.attachments,
    flags: {
      cprInProgress: false,
      cprQuality: init.cprQuality ?? DEFAULT_CPR_QUALITY,
      motion: false,
      ecgNoise: false,
      forceMeasurable: false,
    },
    pacingResponse: init.pacingResponse,
    arrestMechanicalCapture: false,
    ecgPathology: init.ecgPathology ?? NO_ECG_PATHOLOGY,
    hemodynamics: null,
    pacing: null,
    respiration: {
      seed: init.respirationSeed ?? init.seed,
      startedAtMs: atMs,
      breathing: isBreathing(init.vitals.rr),
      restarts: 0,
    },
    pulseThresholdMmHg: init.pulseThresholdMmHg ?? DEFAULT_PULSE_THRESHOLD_MMHG,
    seq: 0,
  };
}
