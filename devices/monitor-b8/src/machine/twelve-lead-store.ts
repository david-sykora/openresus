import { recordIdFrom } from "@openresus/device-sdk/twelve-lead";
import type { PatientSnapshot } from "@openresus/protocol";

import { L12_ANALYSIS_TIMER_ID, L12_READY_TIMER_ID } from "../twelve-lead/twelve-lead-constants.js";
import { withoutView } from "../twelve-lead/twelve-lead-state.js";
import { stepTwelveLead } from "../twelve-lead/twelve-lead-step.js";
import { screenViewOfTwelveLead } from "../twelve-lead/twelve-lead-view.js";
import { PATIENT_BOX_ID } from "./screen-targets.js";
import { sessionTimeOf } from "./session-time.js";

import type {
  StepEnv,
  ViewEffect,
  ViewEvent,
  ViewTimer,
} from "../twelve-lead/twelve-lead-events.js";
import type { OpenedFrom } from "../twelve-lead/twelve-lead-state.js";
import type { TwelveLeadScreenView } from "../twelve-lead/twelve-lead-view.js";
import type { MachineContext } from "./context.js";
import type { MonitorB8Event } from "./events.js";
import type { MonitorQueue } from "./monitor-queue.js";

const TIMER_IDS: Readonly<Record<ViewTimer, string>> = {
  ready: L12_READY_TIMER_ID,
  analysis: L12_ANALYSIS_TIMER_ID,
};

/** The event a timer of the view raises when it runs out. */
const TIMER_EVENTS: Readonly<Record<ViewTimer, MonitorB8Event>> = {
  ready: { type: "timer.l12Ready" },
  analysis: { type: "timer.l12Analysis" },
};

/**
 * What a step of the 12-lead workflow reads from the machine (10, "Server interface"): the clock,
 * the cable of the patient, the setting `twelveLead.patientDataRequired` and the source of the record ids.
 *
 * @param context - The context of the machine.
 * @param patient - The patient to read the cable from; the latest snapshot of the context when omitted.
 * @returns The environment of a step.
 */
export function stepEnvOf(context: MachineContext, patient?: PatientSnapshot): StepEnv {
  const nowMs = sessionTimeOf(context.clock);
  return {
    nowMs,
    localMs: context.localTime(nowMs),
    leads: (patient ?? context.patient)?.attachments.ecgLeads,
    patientDataRequired: context.settings.twelveLead.patientDataRequired,
    newReportId: () => recordIdFrom(context.reportIds),
  };
}

/** The event that opens the menu the view came from: `Procedures`, or the ECG menu at its first tab (B8-L12-026, OQ-1314). */
function menuEventOf(menu: OpenedFrom): MonitorB8Event {
  return { type: "panel.open", menu: menu === "procedures" ? "procedures" : "ecg" };
}

/** Carries out an effect of a step. */
function carryOut(effect: ViewEffect, queue: MonitorQueue): void {
  switch (effect.kind) {
    case "startTimer": {
      const { [effect.timer]: id } = TIMER_IDS;
      const { [effect.timer]: event } = TIMER_EVENTS;
      queue.cancel(id);
      queue.raise(event, { id, delay: effect.delayMs });
      return;
    }
    case "cancelTimer": {
      const { [effect.timer]: id } = TIMER_IDS;
      queue.cancel(id);
      return;
    }
    case "record":
      queue.emit(effect.effect);
      return;
    case "openShared":
      queue.emit({ type: "openTwelveLeadView", reportId: effect.reportId });
      return;
    case "notice":
      queue.raise({ type: "notice.show" });
      return;
    case "menu":
      queue.raise(menuEventOf(effect.menu));
      return;
  }
}

/**
 * Runs one event through the 12-lead workflow and applies the result: the model and the focus, then
 * the effects in order (timers, the record, the open request, the notice, the menu).
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before.
 * @param event - What happened.
 * @param patient - The patient snapshot of the event, when it is not in the context yet.
 */
export function runTwelveLead(
  queue: MonitorQueue,
  context: MachineContext,
  event: ViewEvent,
  patient?: PatientSnapshot,
): void {
  const step = stepTwelveLead(context.twelveLead, event, stepEnvOf(context, patient));
  queue.assign({
    twelveLead: step.model,
    ...(step.focus === undefined ? {} : { focus: step.focus }),
  });
  step.effects.forEach((effect) => {
    carryOut(effect, queue);
  });
}

/**
 * Closes the view without a record: the timers are cancelled and the focus goes to the patient box
 * (B8-L12-019, B8-L12-026, B8-SCR-089). Nothing happens when no view is open.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before.
 */
export function closeTwelveLeadView(queue: MonitorQueue, context: MachineContext): void {
  if (context.twelveLead.view === undefined) {
    return;
  }
  queue.cancel(L12_ANALYSIS_TIMER_ID);
  queue.cancel(L12_READY_TIMER_ID);
  queue.assign({ twelveLead: withoutView(context.twelveLead), focus: PATIENT_BOX_ID });
}

/**
 * The open 12-lead view with its keys, message, values and rows (B8-L12-005 to B8-L12-026), a pure
 * function of the context.
 *
 * @param context - The context of the machine.
 * @returns The view; `undefined` while none is open.
 */
export function twelveLeadViewOf(
  context: Pick<MachineContext, "twelveLead" | "patient" | "settings">,
): TwelveLeadScreenView | undefined {
  return screenViewOfTwelveLead(context.twelveLead, {
    leads: context.patient?.attachments.ecgLeads,
    patientDataRequired: context.settings.twelveLead.patientDataRequired,
  });
}
