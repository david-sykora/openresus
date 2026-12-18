import type { PatientSnapshot } from "@openresus/protocol";
import { ECG_SAMPLE_RATE_HZ, WaveformError, sampleEcg } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { PX_PER_MV } from "../screen/wave-layout.js";

import type { EcgGain } from "./ecg-settings.js";

/** The fixed gains from the largest to the smallest: the order in which `Auto` tries them (D3-ECG-024). */
const FIXED_GAINS_DESCENDING: readonly number[] = [4, 2, 1, 0.5, 0.25];

/** `Auto` fits the QRS into this share of the row height (D3-ECG-024). */
export const AUTO_FILL_SHARE = 0.5;

/** How long the rhythm is looked at when `Auto` measures the QRS, in milliseconds (OQ-2154). */
export const AUTO_WINDOW_MS = 4000;

/** The factor of a fixed gain (D3-ECG-021). */
const FACTORS: ReadonlyMap<EcgGain, number> = new Map<EcgGain, number>([
  ["x0.25", 0.25],
  ["x0.5", 0.5],
  ["x1", 1],
  ["x2", 2],
  ["x4", 4],
]);

/** The gain `Auto` has picked for a row and what it was picked for (D3-ECG-024). */
export interface AutoGain {
  /** The lead, the rhythm and the row height it was picked for; a change of any re-evaluates it. */
  readonly key: string;
  /** The fixed gain factor. */
  readonly factor: number;
}

/**
 * The gain `Auto` picks (D3-ECG-024): the largest fixed gain at which the peak-to-peak height of
 * the QRS fits into 50 % of the row height; `X 0.25` when even that is too large.
 *
 * @param peakToPeakMv - The peak-to-peak amplitude of the shown lead in mV, as the engine draws it.
 * @param rowHeightPx - The height of the row in px.
 * @returns The gain factor.
 */
export function autoFactorFor(peakToPeakMv: number, rowHeightPx: number): number {
  return (
    FIXED_GAINS_DESCENDING.find(
      (factor) => peakToPeakMv * PX_PER_MV * factor <= AUTO_FILL_SHARE * rowHeightPx,
    ) ?? 0.25
  );
}

/**
 * A key that changes with every rhythm change of the server and with every change of the ECG
 * pathology: `Auto` is evaluated again for it (D3-ECG-024).
 *
 * @param patient - The patient snapshot, or `undefined`.
 * @returns The key; empty without a patient.
 */
export function rhythmKeyOf(patient: PatientSnapshot | undefined): string {
  if (patient === undefined) {
    return "";
  }
  const { id, startedAtMs, seed } = patient.rhythm;
  return `${id}:${String(startedAtMs)}:${String(seed)}:${String(patient.ecgPathology.sinceMs)}`;
}

/** The peak-to-peak amplitude of a lead over a window that starts at a time, in mV. */
function peakToPeakMv(patient: PatientSnapshot, lead: EcgLead, fromMs: number): number {
  try {
    const values = sampleEcg({
      rhythm: patient.rhythm,
      pathology: patient.ecgPathology,
      lead,
      t0Ms: fromMs,
      count: Math.round((AUTO_WINDOW_MS * ECG_SAMPLE_RATE_HZ) / 1000),
    });
    return values.length === 0 ? 0 : Math.max(...values) - Math.min(...values);
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // A rhythm the engine refuses has no amplitude to measure; the gain stays at `X 1`.
    return 0;
  }
}

/**
 * The gain `Auto` picks for a lead now (D3-ECG-024): `X 1` while there is no patient, no lead or no
 * amplitude to measure.
 *
 * @param patient - The patient snapshot, or `undefined`.
 * @param lead - The lead shown, or `undefined` for the dashed line.
 * @param rowHeightPx - The height of the row in px.
 * @param nowMs - The session time the window starts at.
 * @returns The key and the fixed gain factor.
 */
export function pickAutoGain(
  patient: PatientSnapshot | undefined,
  lead: EcgLead | undefined,
  rowHeightPx: number,
  nowMs: number,
): AutoGain {
  const key = `${rhythmKeyOf(patient)}|${lead ?? "-"}|${String(rowHeightPx)}`;
  if (patient === undefined || lead === undefined) {
    return { key, factor: 1 };
  }
  const amplitude = peakToPeakMv(patient, lead, Math.max(nowMs, patient.rhythm.startedAtMs));
  return { key, factor: amplitude === 0 ? 1 : autoFactorFor(amplitude, rowHeightPx) };
}

/**
 * The gain factor in use (D3-ECG-021): the fixed factor of the label, or the one `Auto` has picked.
 *
 * @param gain - The gain setting of the row.
 * @param auto - What `Auto` has picked, or `undefined` before it was evaluated.
 * @returns The factor; `1` for `Auto` before its first evaluation.
 */
export function gainFactorOf(gain: EcgGain, auto: AutoGain | undefined): number {
  return gain === "auto" ? (auto?.factor ?? 1) : (FACTORS.get(gain) ?? 1);
}

/** The calibration bar of a gain (D3-ECG-025): its height in px and whether it stands for 0.5 mV. */
export interface CalibrationOf {
  readonly heightPx: number;
  readonly halfMv: boolean;
}

/**
 * The calibration bar at a gain factor (D3-ECG-025): 1 mV at the gain in use; at `X 4` 0.5 mV.
 *
 * @param factor - The gain factor in use.
 * @returns The height and the label variant.
 */
export function calibrationAt(factor: number): CalibrationOf {
  const halfMv = factor === 4;
  return { heightPx: (halfMv ? 0.5 : 1) * PX_PER_MV * factor, halfMv };
}
