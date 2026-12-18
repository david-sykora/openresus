import type { Clock } from "@openresus/kernel";
import type { PatientRhythm, PatientSnapshot } from "@openresus/protocol";
import { createBeatSchedule, sensedQrsBetween } from "@openresus/waveforms";
import type { IntrinsicBeatsBetween, PacingOverlay } from "@openresus/waveforms";

/** How often the detector looks for new QRS complexes, in milliseconds. */
export const QRS_SCAN_MS = 50;

/** The detector does not look further back than this after a jump of the clock, in milliseconds. */
export const QRS_MAX_CATCH_UP_MS = 10_000;

/** What the detector is made from. */
export interface QrsDetectorOptions {
  /** The session clock; the scan runs on it. */
  readonly clock: Clock;
  /** The patient snapshot now; `undefined` before the first one. */
  readonly patient: () => PatientSnapshot | undefined;
  /** Called for each QRS complex with the session time of its onset and its duration, oldest first. */
  readonly onQrs: (atMs: number, qrsMs: number) => void;
  /**
   * The pacing overlay the drawing uses now; `undefined` while the pacer has delivered no pulse, then
   * every beat with a QRS is sensed. With pacing the captured paced complexes are sensed and the
   * intrinsic beats that capture suppresses are not (C3-PAC-088, C3-PAC-038).
   */
  readonly pacing?: () => PacingOverlay | undefined;
}

/** The beats of the rhythm the detector looked at last. */
interface CachedBeats {
  readonly rhythm: PatientRhythm;
  readonly beats: IntrinsicBeatsBetween;
}

/** A running detector. */
export interface QrsDetector {
  /** Stops the scan. */
  dispose(): void;
}

/**
 * The beats of the rhythm of a snapshot that have a QRS complex, from the beat schedule of the
 * waveform engine (C3-ECG-017, `patient.qrs`).
 *
 * @param rhythm - The rhythm of a patient snapshot.
 * @returns The beats of a period; a rhythm that cannot be scheduled has none.
 */
export function beatsOf(rhythm: PatientRhythm): IntrinsicBeatsBetween {
  try {
    const schedule = createBeatSchedule(rhythm);
    return (fromMs, toMs) =>
      schedule.beatsBetween(fromMs, toMs).map((beat) => ({ atMs: beat.at, qrsMs: beat.qrsMs }));
  } catch {
    // A rhythm that cannot be scheduled has no beats; the waveform engine reports it where it draws.
    return () => [];
  }
}

/**
 * Starts the QRS detector on the session clock: it reports each QRS complex of the server rhythm
 * once, as `patient.qrs { at }` (13-statechart). Without pacing every beat with a QRS is sensed
 * (C3-ECG-017); with pacing it senses on the shared sensing function of the waveform engine, so the
 * HR follows the captured complexes and the demand logic of the pacer hears what is drawn
 * (C3-PAC-039, C3-PAC-088).
 *
 * @param options - The clock, the patient and the callback.
 * @returns The running detector.
 */
export function createQrsDetector(options: QrsDetectorOptions): QrsDetector {
  const { clock } = options;
  let scannedUntilMs = clock.now();
  let cached: CachedBeats | undefined;
  const scan = (): void => {
    const nowMs = clock.now();
    const fromMs = Math.max(scannedUntilMs, nowMs - QRS_MAX_CATCH_UP_MS);
    scannedUntilMs = nowMs;
    const patient = options.patient();
    if (patient === undefined || nowMs <= fromMs) {
      return;
    }
    if (cached?.rhythm !== patient.rhythm) {
      cached = { rhythm: patient.rhythm, beats: beatsOf(patient.rhythm) };
    }
    const sensed = sensedQrsBetween({
      fromMs,
      toMs: nowMs,
      pacing: options.pacing?.(),
      beatsBetween: cached.beats,
    });
    for (const qrs of sensed) {
      options.onQrs(qrs.atMs, qrs.qrsMs);
    }
  };
  const handle = clock.setInterval(scan, QRS_SCAN_MS);
  return {
    dispose(): void {
      clock.clearInterval(handle);
    },
  };
}
