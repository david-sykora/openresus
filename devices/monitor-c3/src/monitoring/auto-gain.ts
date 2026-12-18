import type { PatientSnapshot } from "@openresus/protocol";
import { WaveformError, sampleEcg } from "@openresus/waveforms";

import { autoGainInputOf } from "./auto-gain-input.js";
import { waveformLeadOf } from "./ecg-curves.js";
import { autoGainFor } from "./ecg-display.js";

import type { GainFactor } from "./ecg-display.js";
import type { LeadChoice } from "./ecg-leads.js";

/**
 * A key that changes with every rhythm change of the server and with every change of the ECG
 * pathology (its `sinceMs`, which a value set again also gets, PX-05): `Auto` gain is evaluated
 * again for it (C3-ECG-010, OQ-599, OQ-844).
 *
 * @param patient - The patient snapshot.
 * @returns The key; empty without a patient.
 */
export function rhythmKeyOf(patient: PatientSnapshot | undefined): string {
  if (patient === undefined) {
    return "";
  }
  const { id, startedAtMs, seed } = patient.rhythm;
  return `${id}:${String(startedAtMs)}:${String(seed)}:${String(patient.ecgPathology.sinceMs)}`;
}

function peakToPeakMv(patient: PatientSnapshot, lead: LeadChoice, fromMs: number): number {
  try {
    const values = sampleEcg(autoGainInputOf(patient, waveformLeadOf(lead).lead, fromMs));
    return values.length === 0 ? 0 : Math.max(...values) - Math.min(...values);
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // A rhythm the engine refuses has no amplitude to measure; the gain stays at the smallest step needed for nothing.
    return 0;
  }
}

/**
 * The gain `Auto` picks: the largest fixed gain whose peak-to-peak QRS height stays within 50 % of
 * the curve field for the ECG curve with the largest amplitude (C3-ECG-010, OQ-599). It looks at a
 * window of the rhythm that starts now.
 *
 * @param patient - The patient snapshot, or `undefined` before the first one.
 * @param leads - The leads the ECG curves show.
 * @param nowMs - The time now.
 * @returns The fixed gain; `x1` without a patient.
 */
export function pickAutoGain(
  patient: PatientSnapshot | undefined,
  leads: readonly LeadChoice[],
  nowMs: number,
): GainFactor {
  if (patient === undefined) {
    return 1;
  }
  const fromMs = Math.max(nowMs, patient.rhythm.startedAtMs);
  const largest = Math.max(0, ...leads.map((lead) => peakToPeakMv(patient, lead, fromMs)));
  return largest === 0 ? 1 : autoGainFor(largest);
}
