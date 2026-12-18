import { assertEvent } from "xstate";

import { alarmSwitchesOf, pulseToneVolumeOf } from "../../monitoring/beat-tone.js";
import { inspirationMinimum } from "../../monitoring/fi-co2.js";
import { observe, withBreath, withPulse } from "../../monitoring/monitoring-state.js";
import { base } from "../base-setup.js";
import { lookOf } from "../ecg-look.js";
import { storeMonitoring } from "../monitoring-schedule.js";

/** The actions of the SpO2 and CO2 channels (04, "SpO2 and PR", "CO2"): the pleth pulse and the end of a breath. */
export const measurementActions = {
  /**
   * A pleth pulse reaches the sensor while the patient has a pulse: the perfusion bar is redrawn and
   * `tone-pulse` plays at the pitch of the displayed SpO2 once (D3-SPO-011, D3-SPO-012, D3-ECG-072).
   */
  patientPulse: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.pulse");
    if (!context.monitoring.running || context.patient?.flags.pulsePresent !== true) {
      return;
    }
    const nowMs = context.clock.now();
    const look = lookOf(context);
    // The look brings every flag up to date: the wake-up of this moment is replanned below (the heart goes off now).
    const monitoring = observe(withPulse(context.monitoring, look), look, nowMs);
    storeMonitoring(enqueue, monitoring, nowMs);
    const spo2 = monitoring.spo2.spo2;
    const volume = pulseToneVolumeOf(
      spo2,
      context.mode,
      context.traineeSettings.ecg,
      alarmSwitchesOf(context.traineeSettings.alarms),
    );
    if (volume !== undefined) {
      const { sound } = context;
      enqueue(() => {
        sound.playPulse(spo2, volume);
      });
    }
  }),

  /** The end of an exhalation: EtCO2, awRR and FiCO2 are updated and an apnea ends (D3-CO2-004, D3-CO2-006, D3-CO2-007). */
  patientBreathEnd: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "patient.breathEnd");
    const { patient } = context;
    if (!context.monitoring.running || patient === undefined) {
      return;
    }
    const { etco2, rr } = patient.vitals;
    if (etco2 === null || rr === null) {
      return;
    }
    const nowMs = context.clock.now();
    const fi = inspirationMinimum(patient, event.at);
    const breath = withBreath(context.monitoring, { etco2, rr, fi, riseAt: event.riseAt }, nowMs);
    storeMonitoring(enqueue, observe(breath, lookOf(context), nowMs), nowMs);
  }),
};
