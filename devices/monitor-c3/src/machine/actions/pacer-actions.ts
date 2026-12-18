import type { DeviceAction, SessionTimeMs } from "@openresus/protocol";

import { blocksNotice, freshPacer } from "../../pacer/pacer-model.js";
import { reportOf } from "../../pacer/pacer-report.js";
import { stepPacer } from "../../pacer/pacer-step.js";
import { PACER_LINE_KEYS, PACER_TECHNICAL_KEYS, wantedTexts } from "../../pacer/pacer-texts.js";
import { base } from "../base-setup.js";
import { pacerEventOf, pacerInputOf } from "../pacer-events.js";
import { sessionTimeOf } from "../session-time.js";
import { startTimer, stopTimer } from "../timers.js";

import type { PacerEffect } from "../../pacer/pacer-effects.js";
import type { PacerReport, PacerState } from "../../pacer/pacer-model.js";
import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../machine-event.js";
import type { MachineAction } from "../timers.js";

/** The device action that reports the values of the pacer (C3-PAC-096 to C3-PAC-099). */
function pacingChangedOf(report: PacerReport, at: SessionTimeMs): DeviceAction {
  return {
    type: "pacingChanged",
    on: report.on,
    rateBpm: report.rateBpm,
    currentMa: report.currentMa,
    mode: report.mode,
    paused: report.stopped,
    overdrive: report.overdrive,
    ...(report.stopped ? { pauseKind: "stopped" as const } : {}),
    at,
  };
}

/** The action that an effect of a step stands for. */
function actionOf(
  effect: PacerEffect,
  context: MachineContext,
  event: MachineEvent,
): MachineAction {
  switch (effect.kind) {
    case "timer":
      return effect.delayMs === undefined
        ? stopTimer(effect.name)
        : startTimer(effect.name, Math.max(0, effect.delayMs));
    case "log":
      return base.emit({ type: "logEvent", text: effect.text, atMs: context.clock.now() });
    case "send":
      return base.emit({
        type: "sendAction",
        action: pacingChangedOf(effect.report, sessionTimeOf(context.clock)),
      });
    case "raise":
      return base.raise({ type: effect.event });
    case "defibConfirmed":
      return base.raise({ type: "pacer.defibConfirmed", target: effect.target });
    case "reraise":
      return base.raise(event);
  }
}

/** The events that add and remove the texts of the pacer where its state changed them (MS01 to MS05, C3-PAC-061, C3-PAC-089, C3-PAC-090). */
function textEvents(before: PacerState, after: PacerState): readonly MachineEvent[] {
  const was = wantedTexts(before);
  const now = wantedTexts(after);
  const events: MachineEvent[] = [];
  for (const key of PACER_TECHNICAL_KEYS) {
    if (now.technical.includes(key) !== was.technical.includes(key)) {
      events.push(
        now.technical.includes(key) ? { type: "msg.add", key } : { type: "msg.remove", key },
      );
    }
  }
  for (const key of PACER_LINE_KEYS) {
    if (now.line.includes(key) !== was.line.includes(key)) {
      events.push(now.line.includes(key) ? { type: "msg.add", key } : { type: "msg.remove", key });
    }
  }
  return events;
}

/** The actions of the region `pacer` (PA01 to PA56). */
export const pacerActions = {
  /** Runs the pure step of the region for the event and applies its state and effects. */
  pacerStep: base.enqueueActions(({ context, event, enqueue }) => {
    const pacerEvent = pacerEventOf(event);
    if (pacerEvent === undefined) {
      return;
    }
    const step = stepPacer(context.pacer, pacerEvent, pacerInputOf(context, event));
    if (step.state !== context.pacer) {
      enqueue.assign({ pacer: step.state });
    }
    for (const effect of step.effects) {
      enqueue(actionOf(effect, context, event));
    }
    for (const textEvent of textEvents(context.pacer, step.state)) {
      enqueue.raise(textEvent);
    }
    if (blocksNotice(step.state) && !blocksNotice(context.pacer)) {
      enqueue.raise({ type: "notice.blocked" });
    }
  }),

  /**
   * PA41, X17, C3-PAC-101: switching off ends the region, so an active pacer reports that it is off
   * with the values of a reset before `powerChanged { on: false }`. `power.off` is never raised, so
   * the region stops itself in its exit. The timers end with the mission (`endMission`).
   */
  pacerLeave: base.enqueueActions(({ context, enqueue }) => {
    if (context.pacer.reported === undefined) {
      return;
    }
    const reset = reportOf(freshPacer());
    enqueue.emit({
      type: "sendAction",
      action: pacingChangedOf(reset, sessionTimeOf(context.clock)),
    });
  }),
};
