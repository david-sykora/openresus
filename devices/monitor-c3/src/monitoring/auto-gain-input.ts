import type { PatientSnapshot } from "@openresus/protocol";
import { ECG_SAMPLE_RATE_HZ } from "@openresus/waveforms";
import type { EcgLead, EcgSampleInput } from "@openresus/waveforms";

import { AUTO_GAIN_WINDOW_MS } from "./ecg-display.js";

/**
 * The query the gain `Auto` puts to the waveform engine to measure the amplitude of a lead over a
 * window that starts at a time. The patient's `ecgPathology` goes with the rhythm, so an ST
 * elevation counts towards the amplitude.
 *
 * @param patient - The patient snapshot.
 * @param lead - The lead to measure.
 * @param fromMs - Session time the window starts at.
 * @returns The input of `sampleEcg`.
 */
export function autoGainInputOf(
  patient: PatientSnapshot,
  lead: EcgLead,
  fromMs: number,
): EcgSampleInput {
  return {
    rhythm: patient.rhythm,
    pathology: patient.ecgPathology,
    lead,
    t0Ms: fromMs,
    count: Math.round((AUTO_GAIN_WINDOW_MS * ECG_SAMPLE_RATE_HZ) / 1000),
  };
}
