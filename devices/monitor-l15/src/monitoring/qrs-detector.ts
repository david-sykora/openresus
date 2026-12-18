import type { Clock } from "@openresus/device-sdk";
import type { PatientRhythm, PatientSnapshot } from "@openresus/protocol";
import { sensedQrsBetween } from "@openresus/waveforms";
import type { IntrinsicBeatsBetween, PacingOverlay } from "@openresus/waveforms";

import { intrinsicBeatsOf } from "./intrinsic-beats.js";

/**
 * The QRS detector (L15-ECG-007): it reads the beat events of the rhythm of
 * the snapshot, as the waveform engine emits a timestamp for each QRS, and
 * reports each QRS complex once. No signal processing is needed in v1. It
 * senses on the sensing function of the waveform engine: with a pacing
 * overlay the paced complexes of capturing pulses are reported and the beats
 * that capture suppresses in the drawn ECG are not.
 */

/** How often the detector looks for new beats in milliseconds. */
export const DETECTOR_PERIOD_MS = 50;

/** The detector does not look further back than this when the clock jumped, in milliseconds. */
export const DETECTOR_MAX_CATCH_UP_MS = 10_000;

/** A QRS complex the detector found. */
export interface DetectedQrs {
  /** Session time of the onset of the complex in milliseconds. */
  readonly at: number;
  /** Duration of the complex in milliseconds. */
  readonly qrsMs: number;
}

/** What the detector is made from. */
export interface QrsDetectorOptions {
  /** The session clock; the scan runs on it. */
  readonly clock: Clock;
  /** The patient snapshot now; `undefined` before the first one. */
  readonly patient: () => PatientSnapshot | undefined;
  /** Called for each QRS complex with its onset and duration, oldest first. */
  readonly onQrs: (qrs: DetectedQrs) => void;
  /** The pacing overlay the drawing uses now; absent or `undefined` without pacing, then every beat with a QRS is sensed. */
  readonly pacing?: () => PacingOverlay | undefined;
}

/** A running detector. */
export interface QrsDetector {
  /** Stops the scan. */
  dispose(): void;
}

interface CachedBeats {
  readonly rhythm: PatientRhythm;
  readonly key: string;
  readonly beats: IntrinsicBeatsBetween;
}

function beatsOf(rhythm: PatientRhythm, cached: CachedBeats | undefined): CachedBeats {
  if (cached?.rhythm === rhythm) {
    return cached;
  }
  const key = JSON.stringify(rhythm);
  if (cached?.key === key) {
    return { ...cached, rhythm };
  }
  return { rhythm, key, beats: intrinsicBeatsOf(rhythm) };
}

/**
 * Starts the QRS detector on the session clock.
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
    const fromMs = Math.max(scannedUntilMs, nowMs - DETECTOR_MAX_CATCH_UP_MS);
    scannedUntilMs = nowMs;
    const patient = options.patient();
    if (patient === undefined || nowMs <= fromMs) {
      return;
    }
    cached = beatsOf(patient.rhythm, cached);
    const sensed = sensedQrsBetween({
      fromMs,
      toMs: nowMs,
      pacing: options.pacing?.(),
      beatsBetween: cached.beats,
    });
    for (const qrs of sensed) {
      options.onQrs({ at: qrs.atMs, qrsMs: qrs.qrsMs });
    }
  };
  const handle = clock.setInterval(scan, DETECTOR_PERIOD_MS);
  return {
    dispose(): void {
      clock.clearInterval(handle);
    },
  };
}
