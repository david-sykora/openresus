import { mapVitals, roundVital } from "./vital-values.js";

import type { PatientState } from "./patient-state.js";
import type { NumericVitalKey } from "./vital-values.js";

/** A vital whose target is still moving, or about to move. */
export interface ActiveTrend {
  /** The vital. */
  readonly vital: NumericVitalKey;
  /** The value the vital moves to, rounded like the snapshot values. */
  readonly to: number;
  /** Session time at which the vital reaches `to`, in milliseconds. */
  readonly endsAtMs: number;
}

/**
 * Lists the vitals that have not reached their target at a session time: those whose
 * transition has not ended and whose start and end value differ (a transition that
 * has not started yet counts, because the value will move). A vital that already
 * holds its target, or that stays where it is, is not listed.
 *
 * @param state - The patient.
 * @param atMs - Session time to look at, in milliseconds.
 * @returns One entry per such vital, in the order of `NUMERIC_VITAL_KEYS`.
 */
export function activeTrends(state: PatientState, atMs: number): readonly ActiveTrend[] {
  const candidates = mapVitals(state.vitals, (target, vital): ActiveTrend | undefined => {
    const endsAtMs = target.startMs + target.durationMs;
    return atMs < endsAtMs && target.from !== target.to
      ? { vital, to: roundVital(vital, target.to), endsAtMs }
      : undefined;
  });
  // `mapVitals` builds the record in the order of the vital list, so the values keep that order.
  return Object.values(candidates).filter((trend): trend is ActiveTrend => trend !== undefined);
}
