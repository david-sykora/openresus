import { NO_ECG_PATHOLOGY, PatientRhythmSchema, PatientSnapshotSchema } from "@openresus/protocol";
import type {
  Attachments,
  Flags,
  PatientRhythm,
  PatientSnapshot,
  Vitals,
} from "@openresus/protocol";

/** What a test can change in the monitored patient. */
export interface PatientOverrides {
  readonly rhythm?: PatientRhythm;
  readonly vitals?: Partial<Vitals>;
  readonly attachments?: Partial<Attachments>;
  readonly flags?: Partial<Flags>;
}

/** Sinus rhythm at 80 per minute. */
export const SINUS_80: PatientRhythm = PatientRhythmSchema.parse({
  id: "sinus",
  category: "perfusing",
  generator: {
    id: "sinus",
    params: { prMs: 160, qrsMs: 90, rateVariability: 0, morphology: "normal" },
  },
  rateBpm: 80,
  amplitudeMv: 1,
  seed: 1_234_567_890,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 80, qrsMs: 90, pulseless: false },
});

/**
 * Sinus rhythm at 80 per minute that starts at a given time: no beat lies before it, and the first
 * beat has its R peak 205 ms later (the P wave 160 ms, half of the 90 ms QRS complex 45 ms).
 *
 * @param startedAtMs - The session time at which the rhythm starts.
 * @returns The rhythm.
 */
export function sinusStartingAt(startedAtMs: number): PatientRhythm {
  return PatientRhythmSchema.parse({ ...SINUS_80, startedAtMs });
}

/** Asystole: no beat, so no QRS complex is detected (G1-SYN-004). */
export const ASYSTOLE: PatientRhythm = PatientRhythmSchema.parse({
  id: "asystole",
  category: "nonPerfusing",
  generator: { id: "asystole", params: {} },
  rateBpm: null,
  amplitudeMv: 0,
  seed: 1_234_567_891,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 0, rateBpm: 0, qrsMs: 0, pulseless: true },
});

/** Ventricular fibrillation: no QRS complex is detected (G1-SYN-004). */
export const FIBRILLATION: PatientRhythm = PatientRhythmSchema.parse({
  id: "vf",
  category: "nonPerfusing",
  generator: { id: "fibrillation", params: {} },
  rateBpm: 300,
  amplitudeMv: 0.5,
  seed: 1_234_567_892,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 0.5, rateBpm: 300, qrsMs: 0, pulseless: true },
});

/**
 * A monitored adult as the server starts one: sinus rhythm at 80 per minute, SpO2 98 %, EtCO2
 * 38 mmHg, respiration 16 per minute, 120/80 mmHg, a pulse and nothing attached. A test attaches
 * what it needs.
 *
 * @param overrides - Fields to change.
 * @returns A valid patient snapshot.
 */
export function patientWith(overrides: PatientOverrides = {}): PatientSnapshot {
  return PatientSnapshotSchema.parse({
    seq: 1,
    sessionTimeMs: 0,
    rhythm: overrides.rhythm ?? SINUS_80,
    vitals: {
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      mean: 93,
      etco2: 38,
      rr: 16,
      temperatureC: 36.8,
      perfusionIndex: 4,
      cohb: 1,
      methb: 1,
      ...overrides.vitals,
    },
    attachments: {
      pads: false,
      spo2Probe: false,
      nibpCuff: false,
      co2Line: false,
      tempProbe: false,
      ecgLeads: { set: "none", off: [] },
      ...overrides.attachments,
    },
    flags: {
      cprInProgress: false,
      cprQuality: 0,
      motion: false,
      ecgNoise: false,
      forceMeasurable: false,
      pulsePresent: true,
      pacingCaptured: false,
      ...overrides.flags,
    },
    pacingResponse: {
      captureThresholdMa: 70,
      mechanicalCapture: true,
      pacedVitals: { systolic: 90, diastolic: 55, spo2: 94 },
    },
    ecgPathology: NO_ECG_PATHOLOGY,
    respiration: { seed: 987_654_321, startedAtMs: 0 },
  });
}

/** The patient with the therapy pads and the NIBP cuff attached. */
export function attachedPatient(overrides: PatientOverrides = {}): PatientSnapshot {
  return patientWith({
    ...overrides,
    attachments: { pads: true, nibpCuff: true, ...overrides.attachments },
  });
}

/**
 * The patient with everything attached: the pads, the cuff, the pulse oximeter probe, the CO2
 * sampling line and the 3-wire ECG cable with every electrode on. Every source of the screen is
 * available, so every number is the vital of the snapshot.
 */
export function monitoredPatient(overrides: PatientOverrides = {}): PatientSnapshot {
  return patientWith({
    ...overrides,
    attachments: {
      pads: true,
      nibpCuff: true,
      spo2Probe: true,
      co2Line: true,
      ecgLeads: { set: "limb3", off: [] },
      ...overrides.attachments,
    },
  });
}
