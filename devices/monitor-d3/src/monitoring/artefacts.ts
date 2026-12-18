import type { PatientSnapshot } from "@openresus/protocol";
import type { CprOverlay, EcgOverlays } from "@openresus/waveforms";

/** Compression rate drawn while chest compressions are in progress, in compressions per minute (OQ-2429). */
export const CPR_RATE_CPM = 110;

/** Strength of the electrode motion artefact while `flags.motion` is set (OQ-2429). */
export const MOTION_INTENSITY = 0.5;

/** Frequency of the mains noise while `flags.ecgNoise` is set, in Hz (OQ-2429). */
export const MAINS_HZ = 50;

/** Amplitude of the mains noise in mV (OQ-2429). */
export const MAINS_AMPLITUDE_MV = 0.05;

/**
 * The compression overlay of the waveform engine for a patient (D3-ECG-028).
 *
 * @param patient - The patient snapshot.
 * @returns The overlay, or `undefined` while no compressions are in progress.
 */
export function cprOverlayOf(patient: PatientSnapshot): CprOverlay | undefined {
  return patient.flags.cprInProgress
    ? { rateCpm: CPR_RATE_CPM, quality: patient.flags.cprQuality }
    : undefined;
}

/**
 * The artefacts the patient flags add to every ECG row, the `Pads` source included (D3-ECG-028):
 * chest compressions, motion and electrical noise.
 *
 * @param patient - The patient snapshot.
 * @returns The overlays of the waveform engine.
 */
export function ecgOverlaysOf(patient: PatientSnapshot): EcgOverlays {
  const cpr = cprOverlayOf(patient);
  return {
    ...(cpr === undefined ? {} : { cpr }),
    ...(patient.flags.motion ? { motion: { intensity: MOTION_INTENSITY } } : {}),
    ...(patient.flags.ecgNoise
      ? { mains: { frequencyHz: MAINS_HZ, amplitudeMv: MAINS_AMPLITUDE_MV } }
      : {}),
  };
}
