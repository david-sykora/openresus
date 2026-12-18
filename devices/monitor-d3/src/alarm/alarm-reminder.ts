import type { StateMemory } from "./alarm-lamp.js";

/** The reminder tone is planned 60 s after the state began and every 60 s while it lasts (D3-ALM-127). */
export const ALARM_REMINDER_PERIOD_MS = 60_000;

/** Whether the state is one the reminder runs in: alarms off or audio off, never paused or in AED mode (OQ-2227). */
function remindsIn(state: StateMemory, reminderTone: boolean): boolean {
  return reminderTone && (state.name === "off" || state.name === "audioOff");
}

/**
 * How many reminders are due since the state began (D3-ALM-127, AP18): the first 60 s after it
 * began, then one every 60 s while it lasts; none while the setting is off or in another state.
 *
 * @param state - The alarm state and the time it began.
 * @param reminderTone - `alarms.reminderTone`.
 * @param nowMs - The session clock.
 * @returns The count; it restarts at 0 with a new state.
 */
export function reminderTriggersAt(
  state: StateMemory,
  reminderTone: boolean,
  nowMs: number,
): number {
  return remindsIn(state, reminderTone)
    ? Math.floor(Math.max(0, nowMs - state.sinceMs) / ALARM_REMINDER_PERIOD_MS)
    : 0;
}

/**
 * The time of the next reminder.
 *
 * @param state - The alarm state and the time it began.
 * @param reminderTone - `alarms.reminderTone`.
 * @param nowMs - The session clock.
 * @returns A time after `nowMs`, or `undefined` while no reminder runs.
 */
export function nextReminderMs(
  state: StateMemory,
  reminderTone: boolean,
  nowMs: number,
): number | undefined {
  return remindsIn(state, reminderTone)
    ? state.sinceMs +
        (reminderTriggersAt(state, reminderTone, nowMs) + 1) * ALARM_REMINDER_PERIOD_MS
    : undefined;
}
