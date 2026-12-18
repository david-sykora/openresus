import { assertEvent } from "xstate";

import { restoredFromProfile } from "../../alarm/alarm-settings-update.js";
import {
  PULSE_DELAY_MS,
  QRS_TONE_ID,
  alarmSwitchesOf,
  qrsToneVolumeOf,
} from "../../monitoring/beat-tone.js";
import {
  observe,
  relearnNow,
  startMonitoring,
  withQrs,
  IDLE_MONITORING,
} from "../../monitoring/monitoring-state.js";
import { base } from "../base-setup.js";
import { lookOf } from "../ecg-look.js";
import { MONITOR_WAKE_ID, storeMonitoring } from "../monitoring-schedule.js";
import { storeNibp } from "../nibp-store.js";
import { rebasedRowOrigins } from "../sweep-rebase.js";
import { nibpStepAfterSettings } from "./nibp-actions.js";
import { observePacer } from "./pacer-actions.js";
import { storeCategoryChange } from "./therapy-actions.js";

import type { MachineContext } from "../context.js";
import type { PacerQueue } from "../pacer-store.js";
import type { TraineeSettings } from "../trainee-settings.js";

/** The context as it will be once `change` is applied: what the channels look at after a change of the settings or the mode. */
function afterChange(context: MachineContext, change: Partial<MachineContext>): MachineContext {
  return { ...context, ...change };
}

/**
 * Stores a change of the context and lets the channels look at the patient with it: the settings
 * and the mode are what the triggers of a relearn compare (D3-ECG-050), so a change by any route
 * (menu, key, mode entry) takes the same path.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before.
 * @param change - The context fields that change.
 */
export function storeChange(
  queue: PacerQueue,
  context: MachineContext,
  change: Partial<MachineContext>,
): void {
  const next = afterChange(context, change);
  const nowMs = context.clock.now();
  const rowOrigins = rebasedRowOrigins(context, next);
  storeMonitoring(queue, observe(context.monitoring, lookOf(next), nowMs), nowMs, {
    ...change,
    ...(rowOrigins === undefined ? {} : { rowOrigins }),
  });
  // PA02, PA03, PA08 to PA11: the pacer looks at the cable, the pads and the cable ECG as they will be.
  observePacer(queue, context, next);
}

/**
 * The settings a change brings: a new patient category restores `On/Off`, `Level` and the limits of
 * every alarm row from the profile for that category (D3-ALM-210); every alarm is evaluated at once
 * by the settling that follows.
 */
function withRestoredAlarms(context: MachineContext, settings: TraineeSettings): TraineeSettings {
  return settings.category === context.traineeSettings.category
    ? settings
    : {
        ...settings,
        alarms: restoredFromProfile(settings.alarms, context.profile.alarms, settings.category),
      };
}

/** The actions of the monitoring channels (04, "ECG"): the patient, the beats, the settings and the edges in time. */
export const monitoringActions = {
  /** The main screen appears: fresh channels look at the patient (D3-ECG-050: the first valid source starts a relearn); the CO2 module counts its start-up from the switch-on (D3-CO2-002, OQ-2432). */
  startMonitoring: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeMonitoring(
      enqueue,
      startMonitoring(lookOf(context), nowMs, context.missionStartedAt),
      nowMs,
    );
  }),

  /** The device leaves the main screen: the channels stop and no wake-up stays pending. */
  stopMonitoring: base.enqueueActions(({ enqueue }) => {
    enqueue.cancel(MONITOR_WAKE_ID);
    enqueue.assign({ monitoring: IDLE_MONITORING });
  }),

  /** A new snapshot is kept in every state, so that a switch-on sees the patient (04, "Server interface"); the channels see the cable, the pads and the rhythm (EC05, EC06). */
  patientUpdated: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.updated");
    storeChange(enqueue, context, { patient: event.snapshot });
  }),

  /** A QRS: the HR counts it, the heart is drawn, `tone-qrs` plays once and the pleth pulse of the beat is planned (D3-ECG-041, D3-ECG-045, D3-ECG-071, D3-SPO-012). */
  patientQrs: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.qrs");
    const nowMs = context.clock.now();
    const beat = withQrs(context.monitoring, event.at, nowMs);
    storeMonitoring(enqueue, beat.state, nowMs);
    if (context.monitoring.running) {
      // D3-SPO-012: the pleth pulse of this beat reaches the sensor 200 ms after the QRS onset.
      const at = event.at + PULSE_DELAY_MS;
      enqueue.raise({ type: "patient.pulse", at }, { delay: Math.max(0, at - nowMs) });
    }
    const volume = qrsToneVolumeOf(
      beat.drives,
      context.mode,
      context.traineeSettings.ecg,
      alarmSwitchesOf(context.traineeSettings.alarms),
    );
    if (volume !== undefined) {
      const { sound } = context;
      enqueue(() => {
        sound.play(QRS_TONE_ID, volume);
      });
    }
  }),

  /** An edge of a channel is due: the HR second, the end of the hold, the 4 s without a QRS, the heart, `Learning ECG` (EC08 to EC10). */
  monitorWake: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeMonitoring(enqueue, observe(context.monitoring, lookOf(context), nowMs), nowMs);
  }),

  /** D3-PWR-091: the trainee's settings are replaced as a whole; the channels look again with them (D3-ECG-050) and the NIBP series follows a new `Interval` (D3-NBP-014). */
  storeTraineeSettings: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "trainee.settingsChanged");
    storeChange(enqueue, context, { traineeSettings: withRestoredAlarms(context, event.settings) });
    // D3-MAN-020, D3-MAN-024, D3-CPR-010: a new category selects its default energy; a running metronome keeps its pattern.
    storeCategoryChange(enqueue, context, event.settings.category);
    if (context.traineeSettings.nibp.interval !== event.settings.nibp.interval) {
      // D3-NBP-013, D3-NBP-014: a new `Interval` ends or regrids the series.
      const nowMs = context.clock.now();
      storeNibp(enqueue, context, nibpStepAfterSettings(context, event.settings, nowMs), nowMs);
    }
  }),

  /** D3-ECG-092, D3-ECG-050, EC07: `Relearn Arrh.` and a delivered shock start a relearn without an HR hold. */
  relearnWithoutHold: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeMonitoring(enqueue, relearnNow(context.monitoring, nowMs), nowMs);
  }),
};
