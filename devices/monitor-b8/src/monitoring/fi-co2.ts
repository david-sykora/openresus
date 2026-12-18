import type { PatientSnapshot } from "@openresus/protocol";
import { CAPNOGRAM_SAMPLE_RATE_HZ, WaveformError, sampleCapnogram } from "@openresus/waveforms";

import { cprOverlayOf } from "./artefacts.js";

const SAMPLE_PERIOD_MS = 1000 / CAPNOGRAM_SAMPLE_RATE_HZ;

/** FiCO2 is the minimum of the capnogram over this many breath periods before the end of a breath (B8-CO2-003). */
const BREATH_PERIODS = 1;

/** The window never reaches back less than this long, in ms, nor further than {@link MAX_WINDOW_MS}. */
const MIN_WINDOW_MS = 1000;
const MAX_WINDOW_MS = 10_000;

const MS_PER_MINUTE = 60_000;

/**
 * FiCO2 at the end of a breath: the minimum of the capnogram over the last breath, which holds the
 * inspiration (B8-CO2-003). With the baseline of the waveform engine it is 0.
 *
 * @param patient - The patient snapshot.
 * @param endMs - The end of the breath, in session time.
 * @returns The minimum in mmHg; 0 for a patient the waveform engine cannot sample.
 */
export function inspirationMinimum(patient: PatientSnapshot, endMs: number): number {
  const rr = patient.vitals.rr ?? 0;
  const periodMs = rr > 0 ? MS_PER_MINUTE / rr : MAX_WINDOW_MS;
  const windowMs = Math.min(Math.max(periodMs * BREATH_PERIODS, MIN_WINDOW_MS), MAX_WINDOW_MS);
  const first = Math.floor((endMs - windowMs) / SAMPLE_PERIOD_MS);
  const last = Math.floor(endMs / SAMPLE_PERIOD_MS);
  const cpr = cprOverlayOf(patient);
  try {
    const samples = sampleCapnogram({
      seed: patient.respiration.seed,
      startedAtMs: patient.respiration.startedAtMs,
      rr,
      etco2: patient.vitals.etco2 ?? 0,
      t0Ms: first * SAMPLE_PERIOD_MS,
      count: last - first + 1,
      sampleRateHz: CAPNOGRAM_SAMPLE_RATE_HZ,
      ...(cpr === undefined ? {} : { cpr }),
    });
    return Math.max(0, Math.min(...samples));
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // A patient the waveform engine refuses has no capnogram; FiCO2 stays at the baseline.
    return 0;
  }
}
