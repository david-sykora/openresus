import { sessionTimeNow } from "./context.js";
import { isBreathing, respirationSeed } from "./respiration-state.js";
import { evaluateVitalTargets } from "./vital-values.js";

import type { PatientContext } from "./context.js";
import type { PatientState } from "./patient-state.js";

/**
 * Starts a new breath schedule when the patient breathes again after apnoea.
 * The seed and the start stay the same while the patient breathes, so the
 * breath times of a capnogram sampled from them do not jump; they change only
 * at the moment the displayed respiratory rate goes from 0 to above 0 (this
 * also covers a rate that rises through a trend). The new start is the
 * context clock's session time and the new seed comes from the `respiration`
 * fork of the context's generator, so the same state and generator always give
 * the same schedule. The rate is read at the context clock's time; call this
 * before taking a snapshot at that time.
 *
 * Apnoea changes nothing visible, so then only the bookkeeping is updated and
 * `seq` stays; a new start increases `seq`, like every change clients see.
 *
 * @param state - The current patient state (not changed).
 * @param context - Catalogue, session clock and generator.
 * @returns The state, or itself when nothing changed.
 * @throws {PhysiologyError} `INVALID_TIME` for a clock that is not at a session time.
 */
export function updateRespiration(state: PatientState, context: PatientContext): PatientState {
  const atMs = sessionTimeNow(context);
  const breathing = isBreathing(evaluateVitalTargets(state.vitals, atMs).rr);
  const { respiration } = state;
  if (breathing === respiration.breathing) {
    return state;
  }
  if (!breathing) {
    return { ...state, respiration: { ...respiration, breathing } };
  }
  const restarts = respiration.restarts + 1;
  return {
    ...state,
    respiration: {
      seed: respirationSeed(context.rng, restarts),
      startedAtMs: atMs,
      breathing,
      restarts,
    },
    seq: state.seq + 1,
  };
}
