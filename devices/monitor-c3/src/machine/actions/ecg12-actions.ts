import {
  ECG12_TRANSMISSION_MESSAGE_MS,
  PACER_ACTIVE_ECG12_MS,
  stepEcg12,
  stepEcg12Send,
} from "../../ecg12/index.js";
import { base } from "../base-setup.js";
import { ecg12EventOf, ecg12InputOf } from "../ecg12-events.js";
import { sessionTimeOf } from "../session-time.js";
import { startTimer, stopTimer } from "../timers.js";

import type {
  Ecg12Effect,
  Ecg12SendEffect,
  Ecg12SendEvent,
  Ecg12SendTimerName,
} from "../../ecg12/index.js";
import type { MachineContext } from "../context.js";
import type { TimerName } from "../internal-events.js";
import type { MachineEvent } from "../machine-event.js";
import type { MachineAction } from "../timers.js";

/** Starts a timer with a delay, or stops it without one. */
function timerActionOf(name: TimerName, delayMs: number | undefined): MachineAction {
  return delayMs === undefined ? stopTimer(name) : startTimer(name, delayMs);
}

/** The action that an effect of a step stands for (13-statechart, region `ecg12`). */
function actionOf(effect: Ecg12Effect, event: MachineEvent): MachineAction {
  switch (effect.kind) {
    case "timer":
      return timerActionOf(effect.name, effect.delayMs);
    case "notice":
      return base.raise({ type: "notice.show" });
    case "refusal":
      return base.raise({
        type: "msg.add",
        key: "pacerActiveEcg12",
        durationMs: PACER_ACTIVE_ECG12_MS,
      });
    case "reraise":
      return base.raise(event);
    case "windowSaved":
      return base.emit({ type: "ecg12WindowSaved", windowStartMs: effect.windowStartMs });
    case "record":
      return base.emit({
        type: "recordTwelveLead",
        reportId: effect.reportId,
        at: effect.at,
        ageYears: effect.ageYears,
        ageDefaulted: effect.ageDefaulted,
        sex: effect.sex,
        sexDefaulted: effect.sexDefaulted,
      });
    case "openView":
      return base.emit({ type: "openTwelveLeadView", reportId: effect.reportId });
    case "sendFailure":
      return base.raise({
        type: "msg.add",
        key: "ecg12TransmissionFailed",
        durationMs: ECG12_TRANSMISSION_MESSAGE_MS,
      });
    case "sendStart":
      return base.raise({ type: "ecg12.send", destination: effect.destination });
  }
}

/** The timer events of the region `ecg12Send` (DG34..DG36, the flash). */
const SEND_TIMERS: ReadonlyMap<string, Ecg12SendTimerName> = new Map<string, Ecg12SendTimerName>([
  ["timer.ecg12Connect", "ecg12Connect"],
  ["timer.ecg12Send", "ecg12Send"],
  ["timer.ecg12Result", "ecg12Result"],
  ["timer.ecg12Flash", "ecg12Flash"],
]);

/** The input of the region `ecg12Send` that a machine event is, if it is one (DG33..DG37, `ecg12.send`, the timers). */
function sendEventOf(event: MachineEvent): Ecg12SendEvent | undefined {
  if (event.type === "ecg12.send") {
    return { kind: "start", destination: event.destination };
  }
  const timer = SEND_TIMERS.get(event.type);
  return timer === undefined ? undefined : { kind: "timer", name: timer };
}

/** What a step of `ecg12Send` asks the machine to do (DG33..DG36). */
function sendActionOf(effect: Ecg12SendEffect, context: MachineContext): MachineAction {
  switch (effect.kind) {
    case "timer":
      return timerActionOf(effect.name, effect.delayMs);
    case "message":
      return base.raise({
        type: "msg.add",
        key: "ecg12TransmissionSuccess",
        durationMs: ECG12_TRANSMISSION_MESSAGE_MS,
      });
    case "report":
      return base.emit({
        type: "sendAction",
        action: {
          type: "reportTransmitted",
          reportKind: "twelveLead",
          site: effect.site,
          at: sessionTimeOf(context.clock),
        },
      });
  }
}

/** The actions of the region `ecg12` (DG01 to DG27). */
export const ecg12Actions = {
  /** DG33..DG37: a step of the simulated transmission (C3-TX-007..C3-TX-010). */
  ecg12SendStep: base.enqueueActions(({ context, event, enqueue }) => {
    const sendEvent = sendEventOf(event);
    if (sendEvent === undefined) {
      return;
    }
    const step = stepEcg12Send(context.ecg12Send, sendEvent);
    if (step.state !== context.ecg12Send) {
      enqueue.assign({ ecg12Send: step.state });
    }
    for (const effect of step.effects) {
      enqueue(sendActionOf(effect, context));
    }
  }),

  /** Runs the pure step of the region for the event and applies its state and effects. */
  ecg12Step: base.enqueueActions(({ context, event, enqueue }) => {
    const ecg12Event = ecg12EventOf(event);
    if (ecg12Event === undefined) {
      return;
    }
    const step = stepEcg12(context.ecg12, ecg12Event, ecg12InputOf(context));
    if (step.state !== context.ecg12) {
      enqueue.assign({ ecg12: step.state });
    }
    for (const effect of step.effects) {
      enqueue(actionOf(effect, event));
    }
  }),
};
