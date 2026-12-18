import { isAlarmResetOffered } from "../alarm/alarm-state.js";

import type { AlarmStateName } from "../alarm/alarm-state.js";
import type { MachineContext } from "./context.js";

/**
 * The name of the alarm state (05, "Alarm states"); every reader uses this selector, only
 * `applyAlarmTrigger` writes the field.
 *
 * @param context - The context of the machine.
 * @returns The state name.
 */
export function alarmStateNameOf(context: Pick<MachineContext, "alarmState">): AlarmStateName {
  return context.alarmState.name;
}

/**
 * Whether `soft3` reads `Alarm Reset` (D3-ALM-160, D3-MAN-056): the alarms run (the lamp test is
 * over, D3-ALM-009), the state is `normal` or `audioOff` and the mode is not AED.
 *
 * @param context - The context of the machine.
 * @returns `true` in `normal` and `audioOff` outside AED mode.
 */
export function alarmResetOfferedIn(
  context: Pick<MachineContext, "alarmState" | "alarms" | "mode">,
): boolean {
  return context.alarms.running && isAlarmResetOffered(context.alarmState, context.mode);
}
