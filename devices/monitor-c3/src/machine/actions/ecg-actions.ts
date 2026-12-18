import { assertEvent } from "xstate";

import { onHrFirst, onHrNoBeat, onQrs } from "../../monitoring/ecg-beats.js";
import { onLeadOffTimer, reconcileEcg } from "../../monitoring/ecg-channel.js";
import { applyEcgSelection, refreshAutoGain, toggleFilter } from "../../monitoring/ecg-select.js";
import { QRS_MENU_ID, volumeOfEntry } from "../../monitoring/qrs-tone.js";
import { base } from "../base-setup.js";
import { ecgInputOf, qrsInputOf, sourceEventOf } from "./channel-inputs.js";
import { channelAction } from "./channel-run.js";
import { startMonitoringSteps } from "./start-monitoring.js";

import type { SourceEvent } from "../../monitoring/ecg-source.js";

/** The actions of the region `ecg` (EC01 to EC25, MO01 to MO14 as far as they reach the channel). */
export const ecgActions = {
  /** PW10, PW11: the channels start with the mission; a cable or sensor that is on starts at once. */
  startMonitoring: channelAction(startMonitoringSteps),

  /** EC01 to EC14, EC26 to EC28: the patient or the mode changed. */
  ecgChanged: channelAction((context, event) => {
    const input = ecgInputOf(context, event);
    const kind: SourceEvent = sourceEventOf(event.type);
    const step = reconcileEcg(context.monitoring.ecg, input, kind);
    const monitoring = refreshAutoGain(
      { ...context.monitoring, ecg: step.state },
      input.patient,
      input.mode,
      input.nowMs,
      false,
    );
    return {
      monitoring,
      effects: step.effects,
      ...(event.type === "patient.updated" ? { patient: event.snapshot } : {}),
    };
  }),

  /** EC07 to EC14: 1 s after the condition started the no-signal line and the texts show. */
  ecgLeadOffTimer: channelAction((context, event) => {
    const step = onLeadOffTimer(context.monitoring.ecg, ecgInputOf(context, event));
    return { monitoring: { ...context.monitoring, ecg: step.state }, effects: step.effects };
  }),

  /** EC15: a QRS of the server rhythm. */
  ecgQrs: channelAction((context, event) => {
    assertEvent(event, "patient.qrs");
    const step = onQrs(
      context.monitoring.ecg,
      qrsInputOf(context, event),
      event.at,
      event.qrsMs ?? 0,
    );
    return { monitoring: { ...context.monitoring, ecg: step.state }, effects: step.effects };
  }),

  /** EC17: the first HR value. */
  ecgHrFirst: channelAction((context) => ({
    monitoring: { ...context.monitoring, ecg: onHrFirst(context.monitoring.ecg) },
    effects: [],
  })),

  /** EC18: 3.3 s without a QRS. */
  ecgHrNoBeat: channelAction((context) => ({
    monitoring: { ...context.monitoring, ecg: onHrNoBeat(context.monitoring.ecg) },
    effects: [],
  })),

  /** EC15: the heart symbol goes out 200 ms after the beat. */
  ecgHeartOff: base.assign(({ context }) => ({
    monitoring: {
      ...context.monitoring,
      ecg: { ...context.monitoring.ecg, heart: "off" as const },
    },
  })),

  /** EC20, EC23, MO12: a value of the ECG curve menu is confirmed. */
  ecgSelect: channelAction((context, event) => {
    assertEvent(event, "menu.select");
    const selected = applyEcgSelection(
      context.monitoring,
      event,
      context.patient,
      context.mode,
      context.clock.now(),
    );
    const step = reconcileEcg(selected.ecg, ecgInputOf(context, event), "updated");
    return { monitoring: { ...selected, ecg: step.state }, effects: step.effects };
  }),

  /** EC21, EC22: the filter row toggles the 20 Hz filter. */
  ecgFilterToggle: channelAction((context) => ({
    monitoring: toggleFilter(context.monitoring),
    effects: [],
  })),

  /** MO01, MO02, MO04: the highlighted entry of the QRS menu applies at once. */
  qrsApply: base.enqueueActions(({ event, enqueue }) => {
    assertEvent(event, "softkeyMenu.apply");
    const volume = event.menuId === QRS_MENU_ID ? volumeOfEntry(event.entryId) : undefined;
    if (volume !== undefined) {
      enqueue.raise({ type: "sound.volume", source: "qrs", volume });
      if (volume === "off") {
        enqueue.raise({ type: "sound.toneStop", id: "tone-qrs" });
      }
    }
  }),
};
