import type { Clock } from "@openresus/device-sdk";

import { nextReminderMs } from "../alarm/alarm-reminder.js";
import { alarmToneRequestOf } from "./alarm-tone-request.js";

import type { MachineSnapshot } from "../machine/selectors.js";
import type { AlarmToneRequest } from "./alarm-tone-request.js";

/** The handle of a timer of the injected clock. */
type TimerHandle = ReturnType<Clock["setTimeout"]>;

/**
 * Gives the sound engine the alarm tone request of one state of the machine and again each time a
 * reminder is due (D3-SND-009 to D3-SND-013, D3-ALM-127, AP18). The delay of the timer is rounded up
 * and a timer that fires early finds its reminder not yet due and sets itself again, so no reminder
 * is lost and none is counted twice; the delay is at least 1 ms, so a timer never fires again at the
 * instant it fired. The caller starts it at every new state and stops the previous
 * one.
 *
 * @param setRequest - Gives the request to the sound engine.
 * @param clock - The injected session clock.
 * @param state - The state of the machine.
 * @returns The function that cancels the pending reminder timer.
 */
export function driveAlarmTones(
  setRequest: (request: AlarmToneRequest) => void,
  clock: Clock,
  state: MachineSnapshot,
): () => void {
  let handle: TimerHandle | undefined;
  const apply = (): void => {
    const nowMs = clock.now();
    setRequest(alarmToneRequestOf(state, nowMs));
    const due = nextReminderMs(
      state.context.alarmSignals.state,
      state.context.traineeSettings.alarms.reminderTone,
      nowMs,
    );
    handle =
      due === undefined ? undefined : clock.setTimeout(apply, Math.max(1, Math.ceil(due - nowMs)));
  };
  apply();
  return (): void => {
    if (handle !== undefined) {
      clock.clearTimeout(handle);
    }
  };
}
