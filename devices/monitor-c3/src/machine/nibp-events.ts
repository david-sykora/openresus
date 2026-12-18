import { softkeySlotOf } from "./keys.js";

import type { NibpInput, NibpTimerName } from "../nibp/nibp-effects.js";
import type { NibpEvent } from "../nibp/nibp-step.js";
import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./machine-event.js";

/** The timers of the region `nibp` by the type of their event. */
const NIBP_TIMER_EVENTS: ReadonlyMap<string, NibpTimerName> = new Map([
  ["timer.nibpInflate", "nibpInflate"],
  ["timer.nibpDeflate", "nibpDeflate"],
  ["timer.nibpResult", "nibpResult"],
  ["timer.nibpNoCuff", "nibpNoCuff"],
  ["timer.nibpLockout", "nibpLockout"],
  ["timer.nibpText", "nibpText"],
  ["timer.nibpSecond", "nibpSecond"],
  ["timer.nibpClock", "nibpClock"],
]);

const CLOSE: NibpEvent = { kind: "close" };

/** The events that stand for one event of the region whatever their data. */
const FIXED_EVENTS: ReadonlyMap<string, NibpEvent> = new Map<string, NibpEvent>([
  ["dial.press", { kind: "jogPress" }],
  ["press.back", CLOSE],
  ["release.home", CLOSE],
  ["release.monitor", CLOSE],
  ["mode.enterAed", CLOSE],
  ["mode.enterManual", CLOSE],
  ["mode.enterPacer", CLOSE],
  ["patient.cuffOff", { kind: "cuffOff" }],
]);

/**
 * The event of the region `nibp` that a machine event stands for (13-statechart, region `nibp`):
 * the softkeys and the jog dial, the events that close the user interface (NB03), the cuff coming
 * off (NB13), fail now (NB10) and the timers.
 *
 * @param event - A machine event.
 * @returns The event of the region, or `undefined` for an event it does not take.
 */
export function nibpEventOf(event: MachineEvent): NibpEvent | undefined {
  const slot = softkeySlotOf(event.type);
  if (slot !== undefined) {
    return { kind: "softkey", slot };
  }
  if (event.type === "dial.rotate") {
    return { kind: "jogRotate", delta: event.delta };
  }
  if (event.type === "server.nibpFailNow") {
    return { kind: "failNow", failure: event.kind };
  }
  const timer = NIBP_TIMER_EVENTS.get(event.type);
  return timer === undefined ? FIXED_EVENTS.get(event.type) : { kind: "timer", name: timer };
}

/**
 * What the steps of the region look at, read from the context.
 *
 * @param context - The context of the machine.
 * @returns The input of a step.
 */
export function nibpInputOf(context: MachineContext): NibpInput {
  return {
    nowMs: context.clock.now(),
    wallEpochMs: context.wallClock.nowEpochMs(),
    mode: context.mode,
    setup: context.setup,
    cuffOn: context.patient?.attachments.nibpCuff ?? false,
    patient: context.patient,
    armed: context.nibpNextFailure,
  };
}
