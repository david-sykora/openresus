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
  readonly vitals?: Partial<Vitals>;
  readonly attachments?: Partial<Attachments>;
  readonly flags?: Partial<Flags>;
  readonly rhythm?: PatientRhythm;
}

/** Sinus rhythm at 60 per minute, one QRS every second. */
export const SINUS_60: PatientRhythm = PatientRhythmSchema.parse({
  id: "sinus",
  category: "perfusing",
  generator: {
    id: "sinus",
    params: { prMs: 160, qrsMs: 90, rateVariability: 0, morphology: "normal" },
  },
  rateBpm: 60,
  amplitudeMv: 1,
  seed: 1_234_567_890,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 60, qrsMs: 90, pulseless: false },
});

/** A rhythm the waveform engine refuses: the generator takes no parameter `unknown`. */
export const REFUSED_RHYTHM: PatientRhythm = PatientRhythmSchema.parse({
  ...SINUS_60,
  generator: { id: "sinus", params: { unknown: 1 } },
});

/** Asystole: no beats, a wandering baseline. */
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

/** Ventricular fibrillation of 0.5 mV: coarse, so the shared shock advisory decision gives a shock (L15-AED-040). */
export const VENTRICULAR_FIBRILLATION: PatientRhythm = PatientRhythmSchema.parse({
  id: "vf",
  category: "nonPerfusing",
  generator: { id: "fibrillation", params: {} },
  rateBpm: 300,
  amplitudeMv: 0.5,
  seed: 1_234_567_892,
  startedAtMs: 0,
  shockAdvisory: { peakToPeakMv: 0.5, rateBpm: 300, qrsMs: 0, pulseless: true },
});

/** Fine ventricular fibrillation of 0.15 mV: an intermediate rhythm, which the default settings do not shock (L15-AED-043). */
export const FINE_FIBRILLATION: PatientRhythm = PatientRhythmSchema.parse({
  ...VENTRICULAR_FIBRILLATION,
  id: "vf-fine",
  amplitudeMv: 0.15,
  shockAdvisory: { peakToPeakMv: 0.15, rateBpm: 300, qrsMs: 0, pulseless: true },
});

/**
 * A monitored adult: nothing attached, sinus rhythm, a pulse, normal vitals. A test attaches what
 * it needs.
 *
 * @param overrides - Fields to change.
 * @returns A valid patient snapshot.
 */
export function patientWith(overrides: PatientOverrides = {}): PatientSnapshot {
  return PatientSnapshotSchema.parse({
    seq: 1,
    sessionTimeMs: 0,
    rhythm: overrides.rhythm ?? SINUS_60,
    vitals: {
      hr: 60,
      spo2: 97,
      systolic: 120,
      diastolic: 80,
      mean: 93,
      etco2: 38,
      rr: 12,
      temperatureC: 36.8,
      perfusionIndex: 4,
      cohb: 1,
      methb: 0.5,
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

/** The patient with the 3-wire cable on and every electrode on. */
export function cabledPatient(overrides: PatientOverrides = {}): PatientSnapshot {
  return patientWith({
    ...overrides,
    attachments: { ecgLeads: { set: "limb3", off: [] }, ...overrides.attachments },
  });
}

/** The patient with the 5-wire cable on and every electrode on. */
export function fiveWirePatient(overrides: PatientOverrides = {}): PatientSnapshot {
  return patientWith({
    ...overrides,
    attachments: { ecgLeads: { set: "limb5", off: [] }, ...overrides.attachments },
  });
}
