import { MAX_ADVISORY_QRS_MS } from "@openresus/protocol";
import type { PatientRhythm, PatientSnapshot } from "@openresus/protocol";
import { WaveformError, createBeatSchedule, sensedQrsBetween } from "@openresus/waveforms";
import type { IntrinsicBeatsBetween, PacingOverlay } from "@openresus/waveforms";

/**
 * How long before the start of a period a QRS complex may begin and still have its peak in the
 * period: half the longest QRS duration of a rhythm, rounded up (G1-SYN-004).
 */
export const QRS_PEAK_LOOKBEHIND_MS = Math.ceil(MAX_ADVISORY_QRS_MS / 2);

/**
 * The clock time of the R peak of a QRS complex: the middle of the complex, the onset plus half of its
 * duration rounded (G1-SYN-004, OQ-2563).
 *
 * @param onsetMs - The clock time of the onset of the complex.
 * @param qrsMs - The duration of the complex in ms.
 * @returns The clock time of the R peak.
 */
export function rPeakMs(onsetMs: number, qrsMs: number): number {
  return onsetMs + Math.round(qrsMs / 2);
}

/**
 * The beats of a rhythm that have a QRS complex, from the beat schedule of the waveform engine; a
 * rhythm the engine cannot schedule (fibrillation, a continuous generator) has none (G1-SYN-004).
 *
 * @param rhythm - The rhythm of a patient snapshot.
 * @returns The beats of a period.
 */
export function beatsOf(rhythm: PatientRhythm): IntrinsicBeatsBetween {
  try {
    const schedule = createBeatSchedule(rhythm);
    return (fromMs, toMs) =>
      schedule.beatsBetween(fromMs, toMs).map((beat) => ({ atMs: beat.at, qrsMs: beat.qrsMs }));
  } catch (error) {
    if (!(error instanceof WaveformError)) {
      throw error;
    }
    // The engine has no beats for this rhythm (asystole, fibrillation): no QRS is detected.
    return () => [];
  }
}

/** The beats of one rhythm, kept by {@link createBeatsReader}. */
interface CachedBeats {
  readonly rhythm: PatientRhythm;
  readonly beats: IntrinsicBeatsBetween;
}

/**
 * The beats of the rhythm of the latest patient snapshot, made again only when the rhythm object
 * changes, so a caller that asks every frame does not build the beat schedule every time.
 *
 * @param read - Gives the latest patient snapshot, `undefined` before the first one.
 * @returns A function that gives the beats, `undefined` before the first snapshot.
 */
export function createBeatsReader(
  read: () => PatientSnapshot | undefined,
): () => IntrinsicBeatsBetween | undefined {
  let cached: CachedBeats | undefined;
  return () => {
    const patient = read();
    if (patient === undefined) {
      return undefined;
    }
    if (cached?.rhythm !== patient.rhythm) {
      cached = { rhythm: patient.rhythm, beats: beatsOf(patient.rhythm) };
    }
    return cached.beats;
  };
}

/**
 * The R peaks of the QRS complexes that the device detects in a period (G1-SYN-004): every beat with
 * a QRS complex that the sensing of the waveform engine reports, the paced complexes of capturing
 * pulses included when a pacing overlay is given, with no amplitude threshold.
 *
 * @param beats - The beats of the intrinsic rhythm.
 * @param fromMs - The start of the period (inclusive) in clock ms.
 * @param toMs - The end of the period (exclusive) in clock ms.
 * @param pacing - The pacing overlay of the device's own pacing, `undefined` without pacing.
 * @returns The clock times of the R peaks in ascending order, each `fromMs <= peak < toMs`.
 */
export function qrsPeaksBetween(
  beats: IntrinsicBeatsBetween,
  fromMs: number,
  toMs: number,
  pacing?: PacingOverlay,
): readonly number[] {
  if (!(toMs > fromMs)) {
    return [];
  }
  return sensedQrsBetween({
    fromMs: fromMs - QRS_PEAK_LOOKBEHIND_MS,
    toMs,
    pacing,
    beatsBetween: beats,
  })
    .map((qrs) => rPeakMs(qrs.atMs, qrs.qrsMs))
    .filter((peakMs) => peakMs >= fromMs && peakMs < toMs);
}

/** A QRS complex of the intrinsic rhythm with the clock times the device needs: its onset and its R peak. */
export interface IntrinsicComplex {
  /** The clock time of the onset of the complex. */
  readonly onsetMs: number;
  /** The clock time of the R peak, where the device detects the complex (G1-SYN-004). */
  readonly peakMs: number;
}

/**
 * The QRS complexes of the intrinsic rhythm whose R peak lies in a period, with no pacing overlay: the
 * beats the device may sense for its demand rule (G1-PAC-008). The caller decides which of them the
 * refractory period after a pulse hides.
 *
 * @param beats - The beats of the intrinsic rhythm.
 * @param fromMs - The start of the period (inclusive) in clock ms.
 * @param toMs - The end of the period (exclusive) in clock ms.
 * @returns The complexes in ascending order, each `fromMs <= peakMs < toMs`.
 */
export function intrinsicComplexesBetween(
  beats: IntrinsicBeatsBetween,
  fromMs: number,
  toMs: number,
): readonly IntrinsicComplex[] {
  if (!(toMs > fromMs)) {
    return [];
  }
  return sensedQrsBetween({
    fromMs: fromMs - QRS_PEAK_LOOKBEHIND_MS,
    toMs,
    pacing: undefined,
    beatsBetween: beats,
  })
    .map((qrs): IntrinsicComplex => ({ onsetMs: qrs.atMs, peakMs: rPeakMs(qrs.atMs, qrs.qrsMs) }))
    .filter((complex) => complex.peakMs >= fromMs && complex.peakMs < toMs);
}
