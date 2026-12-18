import { assertEvent } from "xstate";

import { nibpResultTimeOf } from "../../alarm/alarm-facts.js";
import { evaluateDeviceAlarms, startAlarms } from "../../alarm/alarm-model.js";
import { withAudioOffGroup } from "../../alarm/alarm-settings.js";
import { activateAllAudible, pauseAllAudio, pressPauseKey } from "../../alarm/pause-key.js";
import { storeAlarms } from "../alarm-store.js";
import { base } from "../base-setup.js";

import type { AlarmsState } from "../../alarm/alarm-model.js";
import type { MachineContext } from "../context.js";

/** The alarms after a change of the pause, evaluated with the settings in force at once (B8-ALM-006). */
function stored(
  context: MachineContext,
  enqueue: Parameters<typeof storeAlarms>[0],
  changed: (alarms: AlarmsState, nowMs: number) => AlarmsState,
): void {
  if (!context.alarms.running) {
    return;
  }
  const nowMs = context.clock.now();
  storeAlarms(enqueue, evaluateDeviceAlarms(changed(context.alarms, nowMs), context, nowMs), nowMs);
}

/**
 * The actions of the alarm system (05): the alarms start with the normal screen and are evaluated
 * after every change of what they read (B8-ALM-006, B8-ALM-010); the audio pause key and the audio
 * controls change the pause and the audio-off group.
 */
export const alarmActions = {
  /** B8-ALM-005, B8-ALM-202: the normal screen appears and every arming criterion starts unmet. */
  startAlarms: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeAlarms(enqueue, startAlarms(context, nowMs), nowMs);
  }),

  /**
   * B8-ALM-003, B8-ALM-006, B8-ALM-008: the alarms are evaluated at the time of the clock. It runs after
   * the action that changed the values, the patient, the NIBP or the settings, and at the
   * wake-up of the next arming, onset delay, pause end, reminder or forced `V Tach`.
   */
  evaluateAlarms: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeAlarms(enqueue, evaluateDeviceAlarms(context.alarms, context, nowMs), nowMs);
  }),

  /** AP01 to AP05, B8-ALM-120 to B8-ALM-127: a release on the audio pause key; it never touches the panel (B8-ALM-134). */
  pauseKey: base.enqueueActions(({ context, enqueue }) => {
    stored(context, enqueue, (alarms, nowMs) =>
      pressPauseKey(
        alarms,
        {
          extendedMin: context.settings.alarms.pauseExtendedMin,
          techDeactivation: context.settings.alarms.techDeactivation,
          nibpResultAtMs: nibpResultTimeOf(context.nibp, nowMs),
        },
        nowMs,
      ),
    );
  }),

  /** AP07, B8-ALM-132: `Pause All Audio for 5 min`. */
  pauseAllAudio: base.enqueueActions(({ context, enqueue }) => {
    stored(context, enqueue, pauseAllAudio);
  }),

  /** AP08, B8-ALM-133: `Activate All Audible Alarms` sets the group to `None` (`storeAudioOffGroup`, run first), ends the pause and restores the alarms. */
  activateAllAudible: base.enqueueActions(({ context, enqueue }) => {
    stored(context, enqueue, activateAllAudible);
  }),

  /** B8-ALM-150, B8-ALM-154: the audio-off group in force changes; a pause neither starts nor ends. */
  storeAudioOffGroup: base.assign(({ context, event }) => {
    assertEvent(event, ["audio.groupSelect", "audio.activateAll"]);
    return {
      settings: withAudioOffGroup(
        context.settings,
        event.type === "audio.groupSelect" ? event.group : "none",
      ),
    };
  }),
};
