import { qrsPeakToPeakMv, qrsSpanOf } from "./beat-measures.test-support.js";
import { BASELINE_WINDOW_MS, jPointMs, relativeSamples } from "./lead-signal.test-support.js";
import { qrsLobesOf } from "./qrs-lobes.test-support.js";

import type { LeadMeasures } from "./beat-measures.test-support.js";
import type { BeatTiming, LeadSignal } from "./lead-signal.test-support.js";

/**
 * Readings of the width of the wide ventricular complexes (VW-01, VW-02): a lead of a
 * wide complex must not look like a narrow spike (`docs/architecture/waveforms.md`, "Quality
 * rules"). Like the other readings they are pure functions over the samples of one lead and the
 * timing of its beats; the baseline is the one of `docs/architecture/twelve-lead.md` section 1.
 */

/** Deflection in millivolts above which a sample counts for the time above the threshold (0.5 mm). */
export const WIDE_DEFLECTION_MV = 0.05;

/** Smallest QRS peak to peak in millivolts of a lead that VW-01 applies to (2.5 mm). */
export const NARROW_LEAD_MIN_PEAK_TO_PEAK_MV = 0.25;

/** Share of `qrsMs` that the time above the threshold must reach in such a lead (VW-01). */
export const MIN_TIME_ABOVE_SHARE = 0.75;

/** Share of `qrsMs` that the width of the dominant lobe at half height must reach (VW-01). */
export const MIN_FWHM_SHARE = 0.3;

/** Smallest R or S in millivolts that makes the T wave of a wide complex discordant by rule (VW-02). */
export const DISCORDANT_MIN_QRS_MV = 0.5;

/** Smallest T peak in millivolts in magnitude of a discordant T wave (VW-02). */
export const DISCORDANT_MIN_T_MV = 0.1;

/** The readings of one lead over the beats of a window (VW-01), each the median over the beats. */
export interface NarrowLeadReading {
  /** QRS peak to peak in millivolts. */
  readonly peakToPeakMv: number;
  /** Milliseconds from 20 ms before the onset to J in which the deflection is larger than 0.05 mV in magnitude. */
  readonly timeAboveMs: number;
  /** Width of the dominant QRS lobe (the lobe with the largest extreme) at half of its extreme, in milliseconds. */
  readonly fwhmMs: number;
}

/**
 * The median of a list of numbers (the mean of the two middle ones for an even count).
 *
 * @param values - The numbers.
 * @returns The median; `NaN` for an empty list.
 */
export function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted.at(middle) ?? Number.NaN;
  return sorted.length % 2 === 1 ? upper : (upper + (sorted.at(middle - 1) ?? Number.NaN)) / 2;
}

/**
 * The time in which the deflection is larger than a threshold in magnitude, from 20 ms before the
 * QRS onset to the J point (the samples count with their grid spacing).
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @param thresholdMv - The threshold in millivolts.
 * @returns The time in milliseconds.
 */
export function timeAboveMs(
  signal: LeadSignal,
  beat: BeatTiming,
  thresholdMv: number = WIDE_DEFLECTION_MV,
): number {
  const { values } = relativeSamples(
    signal,
    beat,
    beat.onsetMs - BASELINE_WINDOW_MS,
    jPointMs(beat),
  );
  return (
    (values.filter((value) => Math.abs(value) > thresholdMv).length * 1000) / signal.sampleRateHz
  );
}

/**
 * The width at half height of the dominant lobe of the QRS (the lobe with the largest extreme).
 *
 * @param signal - The lead.
 * @param beat - The beat.
 * @returns The width in milliseconds; 0 when the QRS has no lobe of 0.05 mV.
 */
export function dominantLobeFwhmMs(signal: LeadSignal, beat: BeatTiming): number {
  const lobes = qrsLobesOf(qrsSpanOf(signal, beat));
  const dominant = lobes.reduce<(typeof lobes)[number] | undefined>(
    (best, lobe) => (Math.abs(lobe.extremeMv) > Math.abs(best?.extremeMv ?? 0) ? lobe : best),
    undefined,
  );
  return dominant?.widthAtHalfMs ?? 0;
}

/**
 * The VW-01 readings of a lead over the beats of a window.
 *
 * @param signal - The lead.
 * @param beats - The beats (at least one).
 * @returns The medians over the beats.
 */
export function narrowLeadReading(
  signal: LeadSignal,
  beats: readonly BeatTiming[],
): NarrowLeadReading {
  return {
    peakToPeakMv: medianOf(beats.map((beat) => qrsPeakToPeakMv(signal, beat))),
    timeAboveMs: medianOf(beats.map((beat) => timeAboveMs(signal, beat))),
    fwhmMs: medianOf(beats.map((beat) => dominantLobeFwhmMs(signal, beat))),
  };
}

/**
 * Whether a lead looks narrow (VW-01): it has a QRS peak to peak of at least 0.25 mV but a time
 * above 0.05 mV below 0.75 `qrsMs` or a dominant lobe narrower than 0.3 `qrsMs` at half height.
 *
 * @param reading - The readings of the lead.
 * @param qrsMs - The QRS duration of the beats in milliseconds.
 * @returns `true` for a narrow lead; a lead below 0.25 mV is never narrow.
 */
export function isNarrowLead(reading: NarrowLeadReading, qrsMs: number): boolean {
  return (
    reading.peakToPeakMv >= NARROW_LEAD_MIN_PEAK_TO_PEAK_MV &&
    (reading.timeAboveMs < MIN_TIME_ABOVE_SHARE * qrsMs || reading.fwhmMs < MIN_FWHM_SHARE * qrsMs)
  );
}

/**
 * Whether the T wave of a lead breaks the discordance rule (VW-02): when R or the magnitude of S
 * is at least 0.5 mV, the T peak must have the sign opposite to the larger of the two and a
 * magnitude of at least 0.1 mV.
 *
 * @param measures - The measures of the lead.
 * @returns `true` when the rule applies to the lead and the T wave does not meet it.
 */
export function breaksDiscordantT(measures: Pick<LeadMeasures, "rMv" | "sMv" | "t">): boolean {
  const largest = Math.max(measures.rMv, -measures.sMv);
  if (largest < DISCORDANT_MIN_QRS_MV) {
    return false;
  }
  const qrsSign = measures.rMv >= -measures.sMv ? 1 : -1;
  return measures.t.peakMv * qrsSign > -DISCORDANT_MIN_T_MV;
}
