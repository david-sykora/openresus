import type { PatientRhythm } from "@openresus/protocol";
import { ECG_LEADS, sampleEcgLeads } from "@openresus/waveforms";
import type { EcgLead } from "@openresus/waveforms";

import { catalogueRhythms } from "./rhythms.js";

/** Length of the benchmark window in milliseconds. */
export const BENCH_DURATION_MS = 10_000;

/** Sample rate of the benchmark in hertz. */
export const BENCH_SAMPLE_RATE_HZ = 500;

/** Samples of the benchmark window per lead. */
export const BENCH_SAMPLE_COUNT = (BENCH_DURATION_MS * BENCH_SAMPLE_RATE_HZ) / 1000;

/** Timed runs of the benchmark per rhythm; the result is their median. */
export const BENCH_RUNS = 7;

/** Rhythm whose time is compared with the target. */
export const BENCH_TARGET_RHYTHM = "atrial-fibrillation";

/**
 * Target time of {@link BENCH_TARGET_RHYTHM} for 12 leads, in milliseconds (CS-05): the median on
 * an idle development machine (load below 1), measured with this command.
 */
export const BENCH_TARGET_MS = 120;

/** Reads a clock in milliseconds. */
export type MillisecondClock = () => number;

/**
 * The median of numbers; the mean of the two middle ones for an even count.
 *
 * @param values - At least one number.
 * @returns The median.
 * @throws {Error} When there is no number.
 */
export function medianOf(values: readonly number[]): number {
  const sorted = [...values].sort((first, second) => first - second);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted.at(middle);
  if (upper === undefined) {
    throw new Error("The median of no numbers is not defined");
  }
  return sorted.length % 2 === 1 ? upper : (upper + (sorted.at(middle - 1) ?? upper)) / 2;
}

/**
 * Times a function: one warm-up run, then `runs` timed runs.
 *
 * @param run - The function to time.
 * @param runs - Number of timed runs (at least 1).
 * @param now - Clock in milliseconds.
 * @returns The median time of the timed runs in milliseconds.
 */
export function measureMedianMs(run: () => void, runs: number, now: MillisecondClock): number {
  run();
  const times = Array.from({ length: runs }, () => {
    const start = now();
    run();
    return now() - start;
  });
  return medianOf(times);
}

/**
 * Draws the benchmark window of a rhythm in the given leads: 10 s at 500 Hz from session time 0.
 *
 * @param rhythm - The rhythm.
 * @param leads - The leads.
 */
export function drawBenchWindow(rhythm: PatientRhythm, leads: readonly EcgLead[]): void {
  sampleEcgLeads({
    rhythm,
    leads: [...leads],
    t0Ms: 0,
    count: BENCH_SAMPLE_COUNT,
    sampleRateHz: BENCH_SAMPLE_RATE_HZ,
  });
}

/** One line of the benchmark result. */
export interface BenchResult {
  /** Catalogue key of the rhythm. */
  readonly rhythmId: string;
  /** Median time of `sampleEcgLeads` for 12 leads in milliseconds. */
  readonly medianMs: number;
}

/**
 * Runs the benchmark for every catalogue rhythm: the median of `runs` runs of `sampleEcgLeads`
 * for 12 leads x 10 s at 500 Hz.
 *
 * @param runs - Timed runs per rhythm.
 * @param now - Clock in milliseconds.
 * @returns One result per rhythm, in catalogue order.
 */
export function runBenchmark(runs: number, now: MillisecondClock): readonly BenchResult[] {
  return catalogueRhythms().map((rhythm) => ({
    rhythmId: rhythm.id,
    medianMs: measureMedianMs(
      () => {
        drawBenchWindow(rhythm, ECG_LEADS);
      },
      runs,
      now,
    ),
  }));
}
