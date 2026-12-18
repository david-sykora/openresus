import type { Clock } from "@openresus/kernel";
import type { PatientRhythm, PatientSnapshot } from "@openresus/protocol";
import { createBeatSchedule, sensedQrsBetween } from "@openresus/waveforms";
import type { IntrinsicBeatsBetween } from "@openresus/waveforms";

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
  /** Called for each QRS complex with the session time of its onset, oldest first. */
  readonly onQrs: (atMs: number) => void;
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
 * waveform engine (B8-ECG-021).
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
 * once (B8-ECG-021, `patient.qrs`). Every beat with a QRS is sensed; the model has no pacing
 * (B8-ECG-017).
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
      pacing: undefined,
      beatsBetween: cached.beats,
    });
    for (const qrs of sensed) {
      options.onQrs(qrs.atMs);
    }
  };
  const handle = clock.setInterval(scan, QRS_SCAN_MS);
  return {
    dispose(): void {
      clock.clearInterval(handle);
    },
  };
}
