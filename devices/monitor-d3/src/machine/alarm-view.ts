import { NO_PRESENTATION, presentationOf } from "../alarm/alarm-presentation.js";
import { alarmFactsOf } from "./alarm-facts.js";

import type { AlarmPresentation } from "../alarm/alarm-presentation.js";
import type { ContextHolder } from "./context-holder.js";

/**
 * The presentation of the alarms: the one selector through which the screen and the sound engine
 * read the alarms. A pure function of the machine state and the clock.
 *
 * @param holder - The snapshot of the machine, or `{ context }`.
 * @param nowMs - The session clock.
 * @returns The presentation; nothing before the lamp test ends and after the switch-off.
 */
export function alarmPresentationOf(holder: ContextHolder, nowMs: number): AlarmPresentation {
  const { context } = holder;
  if (!context.alarms.running) {
    // D3-ALM-009: nothing is presented before the lamp test ends and after the switch-off, so the facts need not be read.
    return NO_PRESENTATION;
  }
  return presentationOf({
    runtime: context.alarms,
    slice: context.alarmState,
    settings: context.traineeSettings.alarms,
    facts: alarmFactsOf(holder),
    nowMs,
  });
}
