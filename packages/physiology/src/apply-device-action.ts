import type { DeviceAction } from "@openresus/protocol";

import { sessionTimeNow } from "./context.js";

import type { PatientContext } from "./context.js";
import type { PatientState } from "./patient-state.js";

/**
 * Applies a device action to the patient. The state is not changed.
 *
 * `pacingChanged` stores what the pacing device reports (on, rate, current,
 * paused, and what the pause does) with the context clock's session time and increases `seq`. Whether
 * the heart is captured is derived from it when a snapshot is created (current
 * at or above the capture threshold and a rate above the intrinsic rate), so a
 * later change of the intrinsic rate or of the threshold is taken into account.
 * Every other action leaves the state as it is: shock outcomes belong to the
 * scenario runtime.
 *
 * @param state - The current patient state.
 * @param action - A device action validated at the boundary.
 * @param context - Catalogue, session clock and generator.
 * @returns The new state, or `state` itself for an action that changes nothing.
 * @throws {PhysiologyError} `INVALID_TIME` for a clock that is not at a session
 *   time (only for `pacingChanged`).
 */
export function applyDeviceAction(
  state: PatientState,
  action: DeviceAction,
  context: PatientContext,
): PatientState {
  if (action.type !== "pacingChanged") {
    return state;
  }
  return {
    ...state,
    pacing: {
      on: action.on,
      rateBpm: action.rateBpm,
      currentMa: action.currentMa,
      paused: action.paused,
      ...(action.pauseKind === undefined ? {} : { pauseKind: action.pauseKind }),
      updatedAtMs: sessionTimeNow(context),
    },
    seq: state.seq + 1,
  };
}
