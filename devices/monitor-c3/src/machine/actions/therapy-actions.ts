import { assertEvent } from "xstate";

import { syncChangedActionOf } from "../../sync/sync-report.js";
import { DEACTIVATED_TEXT } from "../../therapy/therapy-log.js";
import { stepTherapy } from "../../therapy/therapy-step.js";
import { THERAPY_TEXT_KEYS, wantedTherapyTexts } from "../../therapy/therapy-texts.js";
import { base } from "../base-setup.js";
import { sessionTimeOf } from "../session-time.js";
import { therapyEventOf, therapyInputOf } from "../therapy-events.js";
import { startTimer, stopTimer } from "../timers.js";

import type {
  TherapyAnalysisDecidedEffect,
  TherapyAnalysisStartedEffect,
  TherapyEffect,
  TherapyInput,
  TherapyIntervalEffect,
  TherapyLogEffect,
  TherapyRaiseEffect,
  TherapyShockEffect,
  TherapySyncEffect,
  TherapyToneEffect,
  TherapyVoiceDropEffect,
  TherapyVoiceEffect,
} from "../../therapy/therapy-effects.js";
import type { TherapyState } from "../../therapy/therapy-model.js";
import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../machine-event.js";
import type { MachineAction } from "../timers.js";

/** The effects that report to the server or the event log. */
type ReportEffect =
  | TherapyShockEffect
  | TherapyLogEffect
  | TherapySyncEffect
  | TherapyAnalysisStartedEffect
  | TherapyAnalysisDecidedEffect;

const REPORT_KINDS: ReadonlySet<string> = new Set([
  "shock",
  "sync",
  "log",
  "analysisStarted",
  "analysisDecided",
]);

/** The action that a shock, a line of the event log or the sync mode stands for (MA20, SY17, C3-MAN-064). */
function reportActionOf(effect: ReportEffect, context: MachineContext): MachineAction {
  if (effect.kind === "analysisStarted") {
    return base.emit({
      type: "sendAction",
      action: { type: "analysisStarted", at: sessionTimeOf(context.clock) },
    });
  }
  if (effect.kind === "analysisDecided") {
    return base.emit({
      type: "sendAction",
      action: {
        type: "analysisDecided",
        decision: effect.decision,
        at: sessionTimeOf(context.clock),
      },
    });
  }
  if (effect.kind === "log") {
    return base.emit({ type: "logEvent", text: effect.text, atMs: context.clock.now() });
  }
  if (effect.kind === "sync") {
    return base.emit({
      type: "sendAction",
      action: syncChangedActionOf(effect.mode, sessionTimeOf(context.clock)),
    });
  }
  return base.emit({
    type: "sendAction",
    action: {
      type: "defibrillate",
      energyJ: effect.energyJ,
      synchronized: effect.synchronized,
      shockNumber: effect.shockNumber,
      at: sessionTimeOf(context.clock),
    },
  });
}

/** The action that raises the event of an effect for another region. */
function raiseActionOf(
  effect:
    | TherapyRaiseEffect
    | TherapyIntervalEffect
    | TherapyToneEffect
    | TherapyVoiceEffect
    | TherapyVoiceDropEffect,
): MachineAction {
  switch (effect.kind) {
    case "raise":
      return base.raise({ type: effect.event });
    case "interval":
      return base.raise({ type: "cpr.intervalReached", k: effect.k });
    case "tone":
      return base.raise(
        effect.on
          ? { type: "sound.tone", id: effect.id }
          : { type: "sound.toneStop", id: effect.id },
      );
    case "voice":
      return base.raise({ type: "sound.voice", id: effect.id, delayMs: effect.delayMs });
    case "voiceDrop":
      return base.raise({ type: "sound.voiceDrop" });
  }
}

function isReportEffect(effect: TherapyEffect): effect is ReportEffect {
  return REPORT_KINDS.has(effect.kind);
}

/** The action that an effect of a step stands for. */
function actionOf(effect: TherapyEffect, context: MachineContext): MachineAction {
  if (effect.kind === "timer") {
    return effect.delayMs === undefined
      ? stopTimer(effect.name)
      : startTimer(effect.name, effect.delayMs);
  }
  return isReportEffect(effect) ? reportActionOf(effect, context) : raiseActionOf(effect);
}

/** Whether a technical text is on the status/alarm line now. */
function isActive(context: MachineContext, key: string): boolean {
  return context.messages.technical.some((entry) => entry.key === key);
}

/** The technical texts of manual mode follow its state: the owner adds and removes its texts (MS01 to MS03). */
function textEvents(
  context: MachineContext,
  state: TherapyState,
  input: TherapyInput,
): readonly MachineEvent[] {
  const wanted = wantedTherapyTexts(state, input);
  return THERAPY_TEXT_KEYS.flatMap((key): readonly MachineEvent[] => {
    const shouldShow = wanted.includes(key);
    if (shouldShow === isActive(context, key)) {
      return [];
    }
    return [shouldShow ? { type: "msg.add", key } : { type: "msg.remove", key }];
  });
}

/** The actions of the region `therapy` (MA01 to MA41, CT01 to CT07) and of the therapy cable. */
export const therapyActions = {
  /** Runs the pure step of the region for the event and applies its state and effects. */
  therapyStep: base.enqueueActions(({ context, event, enqueue }) => {
    const therapyEvent = therapyEventOf(event);
    if (therapyEvent === undefined) {
      return;
    }
    const input = therapyInputOf(context);
    const step = stepTherapy(context.therapy, therapyEvent, input);
    enqueue.assign({ therapy: step.state });
    for (const effect of step.effects) {
      enqueue(actionOf(effect, context));
    }
    if (step.effects.some((effect) => effect.kind === "analysisDecided")) {
      // AE15 to AE18, C3-AED-085: the decision uses up the one-shot override of the instructor.
      enqueue.assign({ decisionOverride: "auto" });
    }
    for (const textEvent of textEvents(context, step.state, input)) {
      enqueue.raise(textEvent);
    }
  }),

  /**
   * MA36, X17: switching off ends the region; the panel was drawn, so the entry
   * `Defibrillator deactivated` goes out before `powerChanged { on: false }`. The discharge, the
   * tones and the timers end with the mission (`endMission`).
   */
  therapyLeave: base.enqueueActions(({ context, enqueue }) => {
    const { phase } = context.therapy;
    if (phase !== undefined && phase !== "entering") {
      enqueue.emit({ type: "logEvent", text: DEACTIVATED_TEXT, atMs: context.clock.now() });
    }
  }),

  /** AE53: the instructor forces the result of the next analysis, or clears the override (C3-AED-085). */
  storeDecisionOverride: base.assign(({ event }) => {
    assertEvent(event, "server.forceDecision");
    return { decisionOverride: event.decision };
  }),

  /** The instructor plugs the pads into the device or unplugs them (MD-11); kept also while the device is off. */
  storeTherapyCable: base.assign(({ event }) => {
    assertEvent(event, ["patient.cableOn", "patient.cableOff"]);
    return { therapyCableConnected: event.type === "patient.cableOn" };
  }),
};
