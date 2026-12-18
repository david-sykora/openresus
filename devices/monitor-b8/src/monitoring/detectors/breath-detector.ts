import type { Clock } from "@openresus/kernel";
import type { PatientSnapshot } from "@openresus/protocol";
import { CAPNOGRAM_SAMPLE_RATE_HZ, sampleCapnogram } from "@openresus/waveforms";

/** How often the detector looks for new samples of the capnogram, in milliseconds. */
export const BREATH_SCAN_MS = 100;

/** The detector does not look further back than this after a jump of the clock, in milliseconds. */
export const BREATH_MAX_CATCH_UP_MS = 10_000;

/** CO2 in mmHg above which the capnogram is in an exhalation; the fall below it ends it (B8-CO2-003, OQ-1441). */
export const EXHALATION_THRESHOLD_MMHG = 5;

const SAMPLE_PERIOD_MS = 1000 / CAPNOGRAM_SAMPLE_RATE_HZ;

/** What the detector is made from. */
export interface BreathDetectorOptions {
  /** The session clock; the scan runs on it. */
  readonly clock: Clock;
  /** The patient snapshot now; `undefined` before the first one. */
  readonly patient: () => PatientSnapshot | undefined;
  /** Called at the end of each exhalation. */
  readonly onBreathEnd: () => void;
}

/** A running detector. */
export interface BreathDetector {
  /** Stops the scan. */
  dispose(): void;
}

/**
 * The breaths of the patient without the compression overlay: a chest compression moves the
 * capnogram but is no breath (B8-CO2-005).
 */
function breathSamplesOf(
  patient: PatientSnapshot,
  firstIndex: number,
  lastIndex: number,
): Float32Array {
  return sampleCapnogram({
    seed: patient.respiration.seed,
    startedAtMs: patient.respiration.startedAtMs,
    rr: patient.vitals.rr,
    etco2: patient.vitals.etco2,
    t0Ms: firstIndex * SAMPLE_PERIOD_MS,
    count: lastIndex - firstIndex + 1,
    sampleRateHz: CAPNOGRAM_SAMPLE_RATE_HZ,
  });
}

/**
 * Starts the breath detector on the session clock: while a CO2 sampling line is on the airway it
 * reads the capnogram of the patient at 20 Hz and reports `patient.breathEnd` when the waveform has
 * risen above 5 mmHg and fallen back, the end of an exhalation (B8-CO2-003, B8-CO2-004).
 *
 * @param options - The clock, the patient and the callback.
 * @returns The running detector.
 */
export function createBreathDetector(options: BreathDetectorOptions): BreathDetector {
  const { clock } = options;
  let lastIndex = Math.floor(clock.now() / SAMPLE_PERIOD_MS);
  let exhaling = false;
  const scan = (): void => {
    const nowMs = clock.now();
    const patient = options.patient();
    const newest = Math.floor(nowMs / SAMPLE_PERIOD_MS);
    const oldest = Math.floor((nowMs - BREATH_MAX_CATCH_UP_MS) / SAMPLE_PERIOD_MS);
    const first = Math.max(lastIndex + 1, oldest);
    lastIndex = Math.max(lastIndex, newest);
    if (patient?.attachments.co2Line !== true) {
      exhaling = false;
      return;
    }
    if (newest < first) {
      return;
    }
    for (const value of breathSamplesOf(patient, first, newest)) {
      const above = value >= EXHALATION_THRESHOLD_MMHG;
      if (exhaling && !above) {
        options.onBreathEnd();
      }
      exhaling = above;
    }
  };
  const handle = clock.setInterval(scan, BREATH_SCAN_MS);
  return {
    dispose(): void {
      clock.clearInterval(handle);
    },
  };
}
