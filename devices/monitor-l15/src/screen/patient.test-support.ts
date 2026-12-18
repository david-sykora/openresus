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
  /** A rhythm with the generator of the waveform engine, for example `asystole`. */
  readonly rhythm?: PatientRhythm;
}

/** Sinus rhythm at 80 per minute, as the waveform engine's `sinus` generator takes it. */
export const SINUS_RHYTHM: PatientRhythm = PatientRhythmSchema.parse({
  id: "sinus",
  category: "perfusing",
  generator: {
    id: "sinus",
    params: { prMs: 160, qrsMs: 90, rateVariability: 0.02, morphology: "normal" },
  },
  rateBpm: 80,
  amplitudeMv: 1,
  seed: 1_234_567_890,
  startedAtMs: 12_000,
  shockAdvisory: { peakToPeakMv: 1.2, rateBpm: 80, qrsMs: 90, pulseless: false },
});

/** Asystole: no beats, a wandering baseline. */
export const ASYSTOLE_RHYTHM: PatientRhythm = PatientRhythmSchema.parse({
  id: "asystole",
  category: "nonPerfusing",
  generator: { id: "asystole", params: {} },
  rateBpm: null,
  amplitudeMv: 0,
  seed: 1_234_567_891,
  startedAtMs: 12_000,
  shockAdvisory: { peakToPeakMv: 0, rateBpm: 0, qrsMs: 0, pulseless: true },
});

/**
 * A monitored adult in sinus rhythm: pads and probe attached, a 5-wire cable
 * with no electrode off, an arterial line on P1 (test data of the screen tests).
 *
 * @param overrides - Fields to change.
 * @returns A valid patient snapshot.
 */
export function patientWith(overrides: PatientOverrides = {}): PatientSnapshot {
  return PatientSnapshotSchema.parse({
    seq: 1,
    sessionTimeMs: 12_500,
    rhythm: overrides.rhythm ?? SINUS_RHYTHM,
    vitals: {
      hr: 80,
      spo2: 98,
      systolic: 120,
      diastolic: 80,
      mean: 93,
      etco2: 38,
      rr: 16,
      temperatureC: 36.8,
      perfusionIndex: 4.5,
      cohb: 1,
      methb: 0.5,
      ...overrides.vitals,
    },
    attachments: {
      pads: true,
      spo2Probe: true,
      nibpCuff: false,
      co2Line: false,
      tempProbe: false,
      ecgLeads: { set: "limb5", off: [] },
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
    respiration: { seed: 987_654_321, startedAtMs: 4_000 },
  });
}
