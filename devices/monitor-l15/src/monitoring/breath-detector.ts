import type { Clock } from "@openresus/device-sdk";
import type { PatientSnapshot } from "@openresus/protocol";
import { CAPNOGRAM_SAMPLE_RATE_HZ, sampleCapnogram } from "@openresus/waveforms";

import { BREATH_THRESHOLD_MMHG } from "./co2-measures.js";

/**
 * The breath detector (L15-CO2-002, L15-CO2-004): it reads the capnogram of
 * the patient at 20 Hz while a sampling line is attached and reports a breath
 * when the waveform has risen through the threshold and fallen back
 * (OQ-258). CPR compressions are not drawn into the detection: during CPR the
 * numbers follow the server values (L15-CO2-006).
 */

/** How often the detector looks for new samples in milliseconds. */
export const BREATH_SCAN_PERIOD_MS = 100;

/** The detector does not look further back than this when the clock jumped, in milliseconds. */
export const BREATH_MAX_CATCH_UP_MS = 10_000;

const SAMPLE_PERIOD_MS = 1000 / CAPNOGRAM_SAMPLE_RATE_HZ;

/** A breath the detector found. */
export interface DetectedBreath {
  /** Session time in milliseconds at which the waveform rose through the threshold. */
  readonly startedAtMs: number;
  /** Highest CO2 of the breath in mmHg. */
  readonly peakMmHg: number;
}

/** What the detector is made from. */
export interface BreathDetectorOptions {
  /** The session clock; the scan runs on it. */
  readonly clock: Clock;
  /** The patient snapshot now; `undefined` before the first one. */
  readonly patient: () => PatientSnapshot | undefined;
  /** Called for each breath when it is over, oldest first. */
  readonly onBreath: (breath: DetectedBreath) => void;
}

/** A running detector. */
export interface BreathDetector {
  /** Stops the scan. */
  dispose(): void;
}

interface Rise {
  readonly startedAtMs: number;
  readonly peakMmHg: number;
}

function samplesOf(patient: PatientSnapshot, firstIndex: number, lastIndex: number): Float32Array {
  return sampleCapnogram({
    seed: patient.respiration.seed,
    startedAtMs: patient.respiration.startedAtMs,
    rr: patient.vitals.rr,
    etco2: patient.vitals.etco2,
    t0Ms: firstIndex * SAMPLE_PERIOD_MS,
    count: lastIndex - firstIndex + 1,
  });
}

/**
 * Starts the breath detector on the session clock.
 *
 * @param options - The clock, the patient and the callback.
 * @returns The running detector.
 */
export function createBreathDetector(options: BreathDetectorOptions): BreathDetector {
  const { clock } = options;
  let lastIndex = Math.floor(clock.now() / SAMPLE_PERIOD_MS);
  let rise: Rise | undefined;
  const scan = (): void => {
    const nowMs = clock.now();
    const patient = options.patient();
    const newest = Math.floor(nowMs / SAMPLE_PERIOD_MS);
    const oldest = Math.floor((nowMs - BREATH_MAX_CATCH_UP_MS) / SAMPLE_PERIOD_MS);
    const first = Math.max(lastIndex + 1, oldest);
    lastIndex = Math.max(lastIndex, newest);
    if (patient?.attachments.co2Line !== true) {
      rise = undefined;
      return;
    }
    if (newest < first) {
      return;
    }
    samplesOf(patient, first, newest).forEach((value, offset) => {
      rise = step(rise, value, (first + offset) * SAMPLE_PERIOD_MS, options.onBreath);
    });
  };
  const handle = clock.setInterval(scan, BREATH_SCAN_PERIOD_MS);
  return {
    dispose(): void {
      clock.clearInterval(handle);
    },
  };
}

/** One sample: starts, continues or ends a rise through the threshold. */
function step(
  rise: Rise | undefined,
  value: number,
  atMs: number,
  report: (breath: DetectedBreath) => void,
): Rise | undefined {
  if (value >= BREATH_THRESHOLD_MMHG) {
    return rise === undefined
      ? { startedAtMs: atMs, peakMmHg: value }
      : { startedAtMs: rise.startedAtMs, peakMmHg: Math.max(rise.peakMmHg, value) };
  }
  if (rise !== undefined) {
    report({ startedAtMs: rise.startedAtMs, peakMmHg: rise.peakMmHg });
  }
  return undefined;
}
