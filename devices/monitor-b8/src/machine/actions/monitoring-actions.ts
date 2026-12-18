import { assertEvent } from "xstate";

import { liveMenus, sceneOf } from "../../menus/menu-scene.js";
import { beatPreview, beatTone } from "../../monitoring/beat-tone.js";
import { inspirationMinimum } from "../../monitoring/fi-co2.js";
import {
  observe,
  startMonitoring,
  withBreath,
  withQrs,
} from "../../monitoring/monitoring-state.js";
import { observeCuff } from "../../nibp/nibp-commands.js";
import { nibpInputOf } from "../../nibp/nibp-input.js";
import { nibpDoneTone } from "../../sound/nibp-tone.js";
import { base } from "../base-setup.js";
import { MONITOR_WAKE_ID, applySettings, storeMonitoring } from "../monitoring-schedule.js";
import { localOffsetOf, nibpStepOf, storeNibp } from "../nibp-store.js";

import type { ValueOutcome } from "../../menus/menu-definition.js";
import type { SoundEffect } from "../../sound/tone-engine.js";

/** The tones that play once at the new value of a volume that was set in a menu (B8-SND-014). */
function previewsOf(outcome: ValueOutcome): readonly SoundEffect[] {
  const previews: readonly (SoundEffect | undefined)[] = [
    outcome.beatVolume === undefined ? undefined : beatPreview(outcome.beatVolume),
    outcome.nibpVolume === undefined ? undefined : nibpDoneTone(outcome.nibpVolume),
    outcome.alarmPreview === undefined
      ? undefined
      : { type: "previewVolume", ...outcome.alarmPreview },
  ];
  return previews.filter((preview) => preview !== undefined);
}

/** The actions of the monitoring channels (04): the patient, the beats, the breaths and the edges in time. */
export const monitoringActions = {
  /** The latest snapshot is kept in every state, so that a switch-on sees the patient (04, "Server interface"). */
  storePatient: base.assign(({ event }) => {
    assertEvent(event, "patient.updated");
    return { patient: event.snapshot };
  }),

  /** The normal screen appears: fresh channels look at the patient (B8-CO2-001, B8-SPO-003). */
  startMonitoring: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeMonitoring(
      enqueue,
      startMonitoring(context.patient, context.settings, nowMs),
      context.settings,
      nowMs,
    );
  }),

  /** A new snapshot: the channels see the cables, probes, flags and vitals (B8-ECG-002, B8-SPO-011, B8-CO2-010, B8-TMP-004). */
  patientUpdated: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.updated");
    const nowMs = context.clock.now();
    storeMonitoring(
      enqueue,
      observe(context.monitoring, event.snapshot, context.settings, nowMs),
      context.settings,
      nowMs,
      { patient: event.snapshot },
    );
    storeNibp(
      enqueue,
      observeCuff(
        nibpStepOf(context),
        nibpInputOf(context.settings, event.snapshot, localOffsetOf(context)),
        nowMs,
      ),
      nowMs,
    );
  }),

  /** A QRS: the HR is redrawn and the beat tone plays (B8-ECG-021, B8-ECG-031). */
  patientQrs: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.qrs");
    const nowMs = context.clock.now();
    const monitoring = observe(
      withQrs(context.monitoring, event.at),
      context.patient,
      context.settings,
      nowMs,
    );
    storeMonitoring(enqueue, monitoring, context.settings, nowMs);
    const tone = beatTone("ecg", monitoring, context.settings);
    if (tone !== undefined) {
      enqueue.emit(tone);
    }
  }),

  /** A pleth pulse: the pulse tone plays while SpO2 has a value (B8-SPO-007, B8-ECG-031). */
  patientPulse: base.enqueueActions(({ context, enqueue }) => {
    const tone = beatTone("pleth", context.monitoring, context.settings);
    if (tone !== undefined) {
      enqueue.emit(tone);
    }
  }),

  /** The end of a breath: EtCO2, FiCO2 and RR are updated (B8-CO2-003, B8-CO2-004). */
  patientBreath: base.enqueueActions(({ context, enqueue }) => {
    const { patient } = context;
    if (patient === undefined) {
      return;
    }
    const nowMs = context.clock.now();
    const breath = {
      etco2: patient.vitals.etco2 ?? 0,
      rr: patient.vitals.rr ?? 0,
      fi: inspirationMinimum(patient, nowMs),
    };
    storeMonitoring(
      enqueue,
      observe(withBreath(context.monitoring, breath, nowMs), patient, context.settings, nowMs),
      context.settings,
      nowMs,
    );
  }),

  /** The next edge is due (04, "Timings"). */
  monitorWake: base.enqueueActions(({ context, enqueue }) => {
    const nowMs = context.clock.now();
    storeMonitoring(
      enqueue,
      observe(context.monitoring, context.patient, context.settings, nowMs),
      context.settings,
      nowMs,
    );
  }),

  /** B8-PWR-050: a setting of the trainee applies at once and is never written to the profile. */
  storeTraineeSettings: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "trainee.settingsChanged");
    applySettings(enqueue, context, event.settings);
  }),

  /** B8-SCR-078: a value of a menu control applies at once; the notice and the volume previews follow (B8-SND-014). */
  applyPanelValue: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "panel.valueSet");
    const scene = sceneOf(context);
    const menu =
      context.panel === undefined ? undefined : liveMenus(context.menus, scene)(context.panel.menu);
    const outcome = menu?.apply?.(
      context.settings,
      { control: event.control, value: event.value },
      scene,
    );
    if (outcome === undefined) {
      return;
    }
    if (outcome.notice) {
      enqueue.raise({ type: "notice.show" });
    }
    if (outcome.settings !== context.settings) {
      applySettings(enqueue, context, outcome.settings);
    }
    if (outcome.apneaAlarm !== undefined) {
      enqueue.assign({ apneaAlarmOn: outcome.apneaAlarm });
    }
    for (const preview of previewsOf(outcome)) {
      enqueue.emit(preview);
    }
  }),

  /** The channels stop with the switch-off: no wake-up stays pending (B8-PWR-025). */
  stopMonitoring: base.enqueueActions(({ enqueue }) => {
    enqueue.cancel(MONITOR_WAKE_ID);
  }),
};
