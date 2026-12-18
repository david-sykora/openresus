import { assertEvent } from "xstate";

import { withAutoLimits } from "../../alarm/alarm-auto-limits.js";
import { alarmFactsOf } from "../alarm-facts.js";
import { base } from "../base-setup.js";
import { settledAlarmsOf, settledSignalsOf } from "./alarm-state-actions.js";

import type { AlarmTriggerParams } from "./alarm-state-actions.js";

/** The id of the delayed `alarm.wake` event: one at a time, replaced after every settling (05, "Timings"). */
export const ALARM_WAKE_ID = "alarm.wake";

/**
 * The delay of the wake-up, in whole milliseconds and rounded up: a timer truncates a fractional
 * delay, so a rounded-down one could fire before the due time.
 */
export function wakeDelayOf(wakeAt: number, nowMs: number): number {
  return Math.max(0, Math.ceil(wakeAt - nowMs));
}

/** Raises the trigger action from a named action. */
function raiseTrigger(params: AlarmTriggerParams): ReturnType<typeof base.enqueueActions> {
  return base.enqueueActions(({ enqueue }) => {
    enqueue({ type: "applyAlarmTrigger", params });
  });
}

/** The actions of the alarm system that the machine names (the settling, the wake-up and the keys). */
export const alarmActions = {
  /** D3-ALM-007, D3-ALM-009: the alarms are evaluated after every event; the one delayed wake-up is replaced. */
  settleAlarms: base.enqueueActions(({ context, enqueue }) => {
    const alarms = settledAlarmsOf(context);
    enqueue.assign({ alarms });
    enqueue.cancel(ALARM_WAKE_ID);
    if (alarms.wakeAt !== undefined) {
      const delay = wakeDelayOf(alarms.wakeAt, context.clock.now());
      enqueue.raise({ type: "alarm.wake" }, { id: ALARM_WAKE_ID, delay });
    }
  }),

  /** D3-ALM-111, D3-ALM-127: the lamp level and the alarm state are noted with the time they began. */
  settleAlarmSignals: base.assign(({ context }) => ({ alarmSignals: settledSignalsOf(context) })),

  /**
   * D3-ALM-134, AP05, D3-ALM-050: a wake-up that arrives before its due time (a real timer can be 1 ms
   * early) sets the wake-up again, so a due pause end or onset never waits for another event. When the
   * settling runs after it, it replaces this wake-up; the pause end itself is the guard `pauseDue`.
   */
  alarmWake: base.enqueueActions(({ context, enqueue }) => {
    const { wakeAt } = context.alarms;
    const nowMs = context.clock.now();
    if (wakeAt !== undefined && wakeAt > nowMs) {
      enqueue.cancel(ALARM_WAKE_ID);
      enqueue.raise(
        { type: "alarm.wake" },
        { id: ALARM_WAKE_ID, delay: wakeDelayOf(wakeAt, nowMs) },
      );
    }
  }),

  /** AP04 to AP07, D3-CTL-033: a press of the Alarm Pause key. */
  alarmPauseKey: raiseTrigger({ trigger: "press.pause" }),

  /** AL07 to AL10, AL14, D3-ALM-161: a press of the `Alarm Reset` soft key. */
  alarmResetKey: raiseTrigger({ trigger: "press.reset" }),

  /** AP14, AP15, D3-ALM-150: a new session volume. */
  alarmVolumeSet: base.enqueueActions(({ event, enqueue }) => {
    assertEvent(event, "alarm.volumeSet");
    enqueue({ type: "applyAlarmTrigger", params: { trigger: "volume.set", volume: event.volume } });
  }),

  /** D3-ALM-200 to D3-ALM-206: new limits from the values 04 displays; nothing changes when no row qualifies. */
  alarmAutoLimits: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "alarm.autoLimits");
    const current = context.traineeSettings.alarms;
    const next = withAutoLimits(
      current,
      event.rows,
      alarmFactsOf({ context }),
      context.profile.alarms,
    );
    if (next !== current) {
      enqueue.assign({ traineeSettings: { ...context.traineeSettings, alarms: next } });
    }
  }),

  /** AP19, AL17: the switch-off or a loss of power ends every alarm, pause, acknowledgement and latch. */
  alarmsPowerOff: raiseTrigger({ trigger: "power.off" }),
};
