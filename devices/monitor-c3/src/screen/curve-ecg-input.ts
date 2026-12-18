import type { PatientSnapshot } from "@openresus/protocol";
import type { EcgLead, EcgOverlays, EcgSampleInput } from "@openresus/waveforms";

/** The samples a curve asks for. */
export interface CurveWindow {
  /** Session time of the first sample in milliseconds. */
  readonly t0Ms: number;
  /** Number of samples. */
  readonly count: number;
  /** Samples per second. */
  readonly sampleRateHz: number;
}

/**
 * The query an ECG curve puts to the waveform engine for one run of samples. The patient's
 * `ecgPathology` goes with the rhythm, so the ACS pattern of the instructor shows on the
 * curve.
 *
 * @param snapshot - The patient snapshot.
 * @param lead - The lead of the curve.
 * @param window - Session time of the first sample, number of samples and sample rate.
 * @param overlays - The artefacts of the patient flags and the pacing of the pacer.
 * @returns The input of `sampleEcg`.
 */
export function curveEcgInputOf(
  snapshot: PatientSnapshot,
  lead: EcgLead,
  window: CurveWindow,
  overlays: EcgOverlays,
): EcgSampleInput {
  return {
    rhythm: snapshot.rhythm,
    pathology: snapshot.ecgPathology,
    lead,
    t0Ms: window.t0Ms,
    count: window.count,
    sampleRateHz: window.sampleRateHz,
    overlays,
  };
}
