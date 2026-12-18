import { PatientRhythmSchema } from "@openresus/protocol";
import type { PatientRhythm, EcgPathology } from "@openresus/protocol";

import { createBeatSchedule } from "../../schedule/create-beat-schedule.js";
import { sinusRhythm } from "../measure/beat-fixtures.test-support.js";
import { differences, TEST_PATHOLOGY } from "./layer-fixtures.test-support.js";

import type { EcgLead } from "../ecg-lead.js";
import type { LayerTable } from "./layer-data.js";

/**
 * Test helpers of the ACS layer tests (not exported from the package): one beat of a sinus rhythm
 * at 60 beats per minute sampled at 1000 Hz, so that every time of interest is a sample.
 */

/** Samples per second of the measured window. */
export const WINDOW_RATE_HZ = 1000;

/** QRS duration of the measured beat when the options give none, in milliseconds. */
const DEFAULT_QRS_MS = 96;

/** Index of the measured beat. */
const MEASURED_BEAT = 3;

/** Time before the QRS onset that the window contains, in milliseconds. */
const LEAD_IN_MS = 300;

/** Time after the QRS onset that the window contains, in milliseconds. */
const LEAD_OUT_MS = 800;

/** What differs between the measured beats. */
export interface BeatOptions {
  /** The pathology; the acute stage of the test preset at its default ST value when omitted. */
  readonly pathology?: EcgPathology;
  /** QRS duration in milliseconds; 96 when omitted. */
  readonly qrsMs?: number;
  /** Amplitude of the rhythm in millivolts; 1 when omitted. */
  readonly amplitudeMv?: number;
  /** Rate in beats per minute; 60 when omitted. */
  readonly rateBpm?: number;
}

/** A sinus rhythm and the session time of the QRS onset of its measured beat. */
export interface MeasuredBeat {
  /** The rhythm. */
  readonly rhythm: PatientRhythm;
  /** Session time of the QRS onset of the beat. */
  readonly onsetMs: number;
}

/** The window around one beat and the difference the pathology makes in it. */
export interface BeatDifference {
  /** The rhythm. */
  readonly rhythm: PatientRhythm;
  /** Session time of the QRS onset of the beat. */
  readonly onsetMs: number;
  /** The J point: QRS onset plus the QRS duration. */
  readonly jMs: number;
  /** `d(t)` per lead in millivolts. */
  readonly d: Readonly<Record<EcgLead, Float64Array>>;
  /** Value of `d` in a lead at a session time in millivolts. */
  readonly at: (lead: EcgLead, timeMs: number) => number;
}

/**
 * A sinus rhythm without rate variability and its measured beat.
 *
 * @param options - QRS duration, amplitude and rate.
 * @returns The rhythm and the session time of the onset of the measured beat.
 */
function measuredBeat(options: BeatOptions): MeasuredBeat {
  const base = sinusRhythm({
    morphology: "normal",
    qrsMs: options.qrsMs ?? DEFAULT_QRS_MS,
    ...(options.rateBpm === undefined ? {} : { rateBpm: options.rateBpm }),
  });
  const rhythm = PatientRhythmSchema.parse({ ...base, amplitudeMv: options.amplitudeMv ?? 1 });
  const event = createBeatSchedule(rhythm)
    .beatsBetween(0, 6000)
    .filter((candidate) => candidate.qrsMs > 0)
    .at(MEASURED_BEAT);
  if (event === undefined) {
    throw new Error("The rhythm has no beat to measure");
  }
  return { rhythm, onsetMs: event.at };
}

/**
 * `d(t)` around the measured beat of {@link measuredBeat} at 1000 Hz.
 *
 * @param table - The layer data.
 * @param options - Pathology, QRS duration, amplitude and rate.
 * @returns The differences with helpers to read them.
 */
export function beatDifference(table: LayerTable, options: BeatOptions = {}): BeatDifference {
  const { rhythm, onsetMs } = measuredBeat(options);
  const t0Ms = onsetMs - LEAD_IN_MS;
  const d = differences({
    rhythm,
    pathology: options.pathology ?? TEST_PATHOLOGY,
    table,
    t0Ms,
    count: ((LEAD_IN_MS + LEAD_OUT_MS) * WINDOW_RATE_HZ) / 1000,
    sampleRateHz: WINDOW_RATE_HZ,
  });
  return {
    rhythm,
    onsetMs,
    jMs: onsetMs + (options.qrsMs ?? DEFAULT_QRS_MS),
    d,
    at: (lead, timeMs): number => {
      const { [lead]: samples } = d;
      return samples.at(Math.round(timeMs - t0Ms)) ?? Number.NaN;
    },
  };
}
