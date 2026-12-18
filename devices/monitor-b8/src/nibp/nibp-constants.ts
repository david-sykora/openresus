import { MonitorB8SetupProfileSchema } from "@openresus/protocol";
import type { MonitorB8SetupProfile } from "@openresus/protocol";

/**
 * The numbers of the NIBP simulation (04, "NIBP" and "Timings"). Every one is a named constant of
 * the specification (UI-03); a working default names its open question.
 */

/** The NIBP settings of a setup profile (B8-SET-120 to B8-SET-125). */
export type NibpSettings = MonitorB8SetupProfile["nibp"];

/** A cycle time of NIBP Auto in minutes (B8-SET-120). */
export type CycleTimeMin = NibpSettings["cycleTimeMin"];

/** The cycle times `Cycle Time` lists, in the order of the list (B8-NBP-040). */
export const CYCLE_TIMES_MIN: readonly CycleTimeMin[] =
  MonitorB8SetupProfileSchema.shape.nibp.shape.cycleTimeMin.def.values;

/** Milliseconds in a minute. */
export const MS_PER_MIN = 60_000;

/** The pump starts 1.0 s after the start; `Cuff 0` shows from the start (B8-NBP-020). */
export const PUMP_START_DELAY_MS = 1000;

/** The cuff inflates and re-inflates at 25 mmHg/s (B8-NBP-021, B8-NBP-024). */
export const INFLATION_RATE_MMHG_PER_S = 25;

/** The cuff empties at 50 mmHg/s after a result, a failure or a cancel (B8-NBP-013, B8-NBP-025, B8-NBP-061). */
export const VENT_RATE_MMHG_PER_S = 50;

/** The step deflation falls by 10 mmHg per step (B8-NBP-023). */
export const STEP_MMHG = 10;

/** A step is held for two heartbeats (B8-NBP-023). */
export const STEP_BEATS = 2;

/** A step is held at least 1.0 s and at most 3.0 s, 2.0 s while the heart rate is null or 0 (B8-NBP-023). */
export const STEP_MIN_MS = 1000;
export const STEP_MAX_MS = 3000;
export const STEP_DEFAULT_MS = 2000;

/** Seconds in a minute, for the beats of a step. */
export const MS_PER_BEAT_MINUTE = 60_000;

/** A start without a cuff ends with `Cuff loose` after 10 s (B8-NBP-063). */
export const NO_CUFF_MS = 10_000;

/** STAT lasts 5 min from its start (B8-NBP-050). */
export const STAT_PERIOD_MS = 5 * MS_PER_MIN;

/** The next STAT measurement starts 4 s after the previous result or failure (B8-NBP-050). */
export const STAT_GAP_MS = 4000;

/** At least 30 s pass between the end of a measurement and the next automatic start (B8-NBP-042). */
export const AUTO_MIN_GAP_MS = 30_000;

/** The initial pressure of `Auto Initial Inflate` for the adult cuff (B8-NBP-022, B8-NBP-075). */
export const AUTO_INITIAL_PRESSURE_MMHG = 135;

/** A later measurement inflates to the previous systolic + 30, rounded to 5, within 100 to 250 (B8-NBP-022). */
export const TARGET_OFFSET_MMHG = 30;
export const TARGET_ROUNDING_MMHG = 5;
export const TARGET_MIN_MMHG = 100;
export const TARGET_MAX_MMHG = 250;

/** The systolic search: a server systolic above target - 5 re-inflates to systolic + 30, at most 280 (B8-NBP-024). */
export const SEARCH_MARGIN_MMHG = 5;
export const SEARCH_OFFSET_MMHG = 30;
export const SEARCH_MAX_MMHG = 280;

/** The step deflation ends at the first step at or below the diastolic minus 10, 40 without a diastolic (B8-NBP-025). */
export const END_MARGIN_MMHG = 10;
export const END_WITHOUT_DIASTOLIC_MMHG = 40;

/** OQ-1448: the end pressure never goes below 0 mmHg, so a diastolic below 10 mmHg still ends the steps. */
export const END_FLOOR_MMHG = 0;

/** The cuff pressure is redrawn at least 4 times per second (B8-NBP-006). */
export const CUFF_REDRAW_MS = 250;

/** The progress bar of STAT counts the 5 min of the period (B8-NBP-008). */
export const STAT_BAR_MIN = 5;
