import type { PatientSnapshot } from "@openresus/protocol";
import type { EcgLead, EcgOverlays, EcgSampleInput } from "@openresus/waveforms";

import { ECG_RATE_HZ } from "./channel-geometry.js";

/**
 * The query the ECG sampler of a channel puts to the waveform engine for one run of one lead. The
 * patient's `ecgPathology` goes with the rhythm, so the ACS pattern of the instructor shows on
 * the channel.
 *
 * @param patient - The patient snapshot.
 * @param overlays - The artefacts of the patient flags, the pacing and the shocks.
 * @param lead - The lead of the run.
 * @param startMs - Session time of the first sample.
 * @param count - Number of samples.
 * @returns The input of `sampleEcg`.
 */
export function ecgSampleInputOf(
  patient: PatientSnapshot,
  overlays: EcgOverlays,
  lead: EcgLead,
  startMs: number,
  count: number,
): EcgSampleInput {
  return {
    rhythm: patient.rhythm,
    pathology: patient.ecgPathology,
    lead,
    t0Ms: startMs,
    count,
    sampleRateHz: ECG_RATE_HZ,
    overlays,
  };
}
