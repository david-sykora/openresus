import type { CuffRun } from "./nibp-model.js";

/** The cuff starts to inflate 0.1 s after `Start` (C3-NBP-007). */
export const CUFF_START_DELAY_MS = 100;
/** The realistic profile inflates at 32 mmHg/s (C3-NBP-009, OQ-616). */
export const INFLATION_MMHG_PER_S = 32;
/** The realistic profile deflates at 6 mmHg/s (C3-NBP-009, OQ-616). */
export const DEFLATION_MMHG_PER_S = 6;
/** The demo profile inflates to the initial pressure in 4.9 s (C3-NBP-009). */
export const DEMO_INFLATION_MS = 4900;
/** The demo profile deflates to 0 in 4.8 s (C3-NBP-009). */
export const DEMO_DEFLATION_MS = 4800;
/** The result comes 1.0 s after the bar reaches 0 (C3-NBP-009). */
export const RESULT_DELAY_MS = 1000;
/** Without a cuff `Stop` shows for 3 s before the text (C3-NBP-023). */
export const NO_CUFF_MS = 3000;
/** The measurement softkeys are greyed for 5 s after a result or a failure (C3-NBP-011). */
export const LOCKOUT_MS = 5000;
/** The failure and no-signal texts stay until the next start, at most 60 s (C3-NBP-022, OQ-624). */
export const TEXT_MS = 60_000;
/** The countdown steps once a second (C3-NBP-014). */
export const SECOND_MS = 1000;
/** The clock symbol and the alarm-off symbol alternate every second (C3-NBP-016, OQ-619). */
export const CLOCK_MS = 1000;

const MS_PER_S = 1000;

/** The setup choice `simulation.nibpDurationProfile` (C3-SET-145). */
export type NibpDurationProfile = "realistic" | "demo";

/**
 * The run of the cuff pressure of a measurement that starts now (C3-NBP-009).
 *
 * @param profile - The measurement profile of the simulation setup.
 * @param peakMmHg - The initial pressure in mmHg.
 * @param startMs - The clock time of the `Start` press.
 * @returns The run, with the bar rising from 0.1 s after the press.
 */
export function startCuffRun(
  profile: NibpDurationProfile,
  peakMmHg: number,
  startMs: number,
): CuffRun {
  const realistic = profile === "realistic";
  return {
    inflateFrom: startMs + CUFF_START_DELAY_MS,
    inflateMs: realistic
      ? Math.round((peakMmHg * MS_PER_S) / INFLATION_MMHG_PER_S)
      : DEMO_INFLATION_MS,
    deflateMs: realistic
      ? Math.round((peakMmHg * MS_PER_S) / DEFLATION_MMHG_PER_S)
      : DEMO_DEFLATION_MS,
    peakMmHg,
    deflateFrom: undefined,
  };
}

/**
 * The time from `Start` to the end of the inflation: the delay of the timer `nibpInflate`
 * (13-statechart, NB04).
 *
 * @param run - The run.
 * @returns Milliseconds.
 */
export function inflationEndDelayMs(run: CuffRun): number {
  return CUFF_START_DELAY_MS + run.inflateMs;
}

/**
 * The pressure of the cuff bar at a time (C3-NBP-008): 0 before the bar rises, a linear rise to
 * the peak, a linear fall to 0, 0 afterwards. A pure function of the run and the clock.
 *
 * @param run - The run of the measurement, or `undefined` when none goes on.
 * @param nowMs - The clock time.
 * @returns The pressure in mmHg.
 */
export function cuffPressureAt(run: CuffRun | undefined, nowMs: number): number {
  if (run === undefined) {
    return 0;
  }
  if (run.deflateFrom !== undefined) {
    const left = 1 - (nowMs - run.deflateFrom) / run.deflateMs;
    return Math.min(Math.max(left, 0), 1) * run.peakMmHg;
  }
  const risen = (nowMs - run.inflateFrom) / run.inflateMs;
  return Math.min(Math.max(risen, 0), 1) * run.peakMmHg;
}
