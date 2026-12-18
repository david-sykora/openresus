import type { Clock } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";
import { CAPNOGRAM_SAMPLE_RATE_HZ, WaveformError, sampleCapnogram } from "@openresus/waveforms";

/** How often the detector looks for new samples of the capnogram, in milliseconds. */
export const BREATH_SCAN_MS = 100;

/** The detector does not look further back than this after a jump of the clock, in milliseconds. */
export const BREATH_MAX_CATCH_UP_MS = 10_000;

/** The CO2 in mmHg above which the capnogram is in an exhalation; a lower EtCO2 uses half of itself (D3-CO2-004, OQ-2432). */
export const EXHALATION_THRESHOLD_MMHG = 5;

const SAMPLE_PERIOD_MS = 1000 / CAPNOGRAM_SAMPLE_RATE_HZ;

/** What the detector is made from. */
export interface BreathDetectorOptions {
  /** The session clock; the scan runs on it. */
  readonly clock: Clock;
  /** The patient snapshot now; `undefined` before the first one. */
  readonly patient: () => PatientSnapshot | undefined;
  /**
   * Called at the end of each exhalation with the session time of the sample that fell below the
   * threshold and the session time of the first sample above it (the rise of that exhalation).
   */
  readonly onBreathEnd: (atMs: number, riseAtMs: number) => void;
}

/** A running detector. */
export interface BreathDetector {
  /** Stops the scan. */
  dispose(): void;
}

/**
 * The CO2 level that separates an exhalation from the rest.
 *
 * @param patient - The patient snapshot.
 * @returns The threshold in mmHg: 5, or half of a lower EtCO2.
 */
export function thresholdOf(patient: PatientSnapshot): number {
  return Math.min(EXHALATION_THRESHOLD_MMHG, (patient.vitals.etco2 ?? 0) / 2);
}

/** The breaths of the capnogram: the pulses that compressions alone bring are no breaths (D3-CO2-013), so they are not asked for. */
function samplesOf(patient: PatientSnapshot, firstIndex: number, lastIndex: number): Float32Array {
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
 * Starts the breath detector on the session clock: while a sampling line is on the airway it reads
 * the capnogram of the patient at 20 Hz and reports the end of each exhalation, when the waveform
 * has risen above the threshold and fallen back below it (D3-CO2-004, D3-CO2-006). Chest
 * compressions are no breaths (D3-CO2-013).
 *
 * @param options - The clock, the patient and the callback.
 * @returns The running detector.
 */
export function createBreathDetector(options: BreathDetectorOptions): BreathDetector {
  const { clock } = options;
  let lastIndex = Math.floor(clock.now() / SAMPLE_PERIOD_MS);
  let exhaling = false;
  let riseAtMs = 0;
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
    const threshold = thresholdOf(patient);
    try {
      samplesOf(patient, first, newest).forEach((value, index) => {
        const above = threshold > 0 && value >= threshold;
        if (!exhaling && above) {
          riseAtMs = (first + index) * SAMPLE_PERIOD_MS;
        }
        if (exhaling && !above) {
          options.onBreathEnd((first + index) * SAMPLE_PERIOD_MS, riseAtMs);
        }
        exhaling = above;
      });
    } catch (error) {
      if (!(error instanceof WaveformError)) {
        throw error;
      }
      // A patient the waveform engine refuses has no breaths; the detector reports none.
      exhaling = false;
    }
  };
  const handle = clock.setInterval(scan, BREATH_SCAN_MS);
  return {
    dispose(): void {
      clock.clearInterval(handle);
    },
  };
}
