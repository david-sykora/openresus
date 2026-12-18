import type { DeviceAction } from "@openresus/protocol";

import { ecgSourceAvailable } from "./availability.js";
import { PACING_MODE } from "./pacing-state.js";
import { beatsOf } from "./qrs-sense.js";
import { sessionTimeAt } from "./session-time.js";

import type { MachineContext } from "./context.js";
import type { PacingInput } from "./pacing-pulses.js";
import type { PacingState } from "./pacing-state.js";

/**
 * The `pacingChanged` action of a start, a stop or a change of a value while pacing runs
 * (G1-PAC-006, G1-PLT-013): the state after the press, always in the mode `demand` and never
 * paused, without `overdrive` and `pauseKind` (G1-PAC-007).
 *
 * @param state - The pacing state after the press.
 * @param atMs - The time of the press.
 * @returns The action to send.
 */
export function pacingActionOf(state: PacingState, atMs: number): DeviceAction {
  return {
    type: "pacingChanged",
    on: state.on,
    rateBpm: state.rateBpm,
    currentMa: state.currentMa,
    mode: PACING_MODE,
    paused: false,
    at: sessionTimeAt(atMs),
  };
}

/**
 * What a look at the pacer reads of the machine: the clock time, the beats of the rhythm of the latest
 * snapshot while the ECG source in use is available, and the capture flag of that snapshot
 * (G1-PAC-009, OQ-2616).
 *
 * @param context - The context of the machine.
 * @returns The input of the look.
 */
export function pacingInputOf(context: MachineContext): PacingInput {
  const { snapshot } = context;
  return {
    nowMs: context.clock.now(),
    beats:
      snapshot !== undefined && ecgSourceAvailable(snapshot, context.ecgSource)
        ? beatsOf(snapshot.rhythm)
        : undefined,
    captured: snapshot?.flags.pacingCaptured === true,
  };
}
