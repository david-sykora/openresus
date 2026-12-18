import type { VitalTarget } from "./vital-target.js";

/**
 * A rhythm rate that is moving to a new value. The drawn rate changes in whole
 * beats per minute, at most once per `RATE_STEP_MS` of `rhythm-rate.ts`, so a trend never
 * floods the devices with changed rhythms.
 */
export interface RateFollow {
  /** The rate over time: from the rate the rhythm had to the clamped heart rate it follows. */
  readonly target: VitalTarget;
  /** Session time of the last step (or of the start), in milliseconds. */
  readonly syncedAtMs: number;
}
