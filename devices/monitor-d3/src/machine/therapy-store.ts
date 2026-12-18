import { metronomeDeadline } from "../metronome/metronome-step.js";
import { therapyDeadline } from "../therapy/therapy-advance.js";
import { isActionEffect, isToneEffect, isVoiceQueueEffect } from "../therapy/therapy-effects.js";
import { KEY_TONE_ID } from "./actions/input-actions.js";
import { sessionTimeAt } from "./session-time.js";

import type { MetronomeEffect, MetronomeStep } from "../metronome/metronome-step.js";
import type {
  ActionEffect,
  TherapyEffect,
  ToneEffect,
  VoiceQueueEffect,
} from "../therapy/therapy-effects.js";
import type { TherapyStep } from "../therapy/therapy-model.js";
import type { AlarmTriggerCall } from "./actions/alarm-state-actions.js";
import type { MachineContext } from "./context.js";
import type { MonitorQueue } from "./monitoring-schedule.js";

/** The id of the delayed `therapy.wake` event: one at a time, replaced after every change (07, "Timings"). */
export const THERAPY_WAKE_ID = "therapy.wake";

/** The id of the delayed `metronome.wake` event: one at a time, replaced after every change. */
export const METRONOME_WAKE_ID = "metronome.wake";

/** The queue of an `enqueueActions` action with the function call that runs a side effect in order. */
export interface TherapyQueue extends MonitorQueue {
  (action: (() => void) | AlarmTriggerCall): void;
}

/** Carries out a voice effect of the AED mode: a prompt, or the clearing of the queue (06, D3-SND-026). */
function runVoiceEffect(context: MachineContext, effect: VoiceQueueEffect): void {
  if (effect.kind === "clearVoices") {
    context.sound.clearVoices();
  } else if (context.profile.aed.voicePrompts) {
    // D3-AED-106: with the voice prompts off nothing is queued.
    context.sound.speak({ id: effect.id, trigger: effect.trigger });
  }
}

/** Carries out a tone effect of the key and the charge (D3-MAN-019, D3-MAN-030, D3-MAN-033). */
function runToneEffect(context: MachineContext, effect: ToneEffect): void {
  const { sound } = context;
  switch (effect.kind) {
    case "keyTone":
      sound.play(KEY_TONE_ID, context.traineeSettings.keyVolume);
      return;
    case "chargingTone":
      sound.startCharging(effect.chargeTimeS, effect.volume);
      return;
    case "chargeDoneTone":
      sound.play("tone-charge-done", effect.volume);
      return;
    case "stopTone":
      sound.stop(effect.tone);
      return;
  }
}

/** Sends the device action of an effect: the shock, the sync flag, the analysis (D3-MAN-043, D3-SYN-020, D3-AED-032, D3-AED-035). */
function runActionEffect(context: MachineContext, effect: ActionEffect): void {
  switch (effect.kind) {
    case "defibrillate":
      context.sendAction({
        type: "defibrillate",
        energyJ: effect.energyJ,
        synchronized: effect.synchronized,
        shockNumber: effect.shockNumber,
        at: sessionTimeAt(effect.atMs),
      });
      return;
    case "syncChanged":
      context.sendAction({ type: "syncChanged", on: effect.on, at: sessionTimeAt(effect.atMs) });
      return;
    case "analysisStarted":
      context.sendAction({ type: "analysisStarted", at: sessionTimeAt(effect.atMs) });
      return;
    case "analysisDecided":
      context.sendAction({
        type: "analysisDecided",
        decision: effect.decision,
        at: sessionTimeAt(effect.atMs),
      });
      return;
  }
}

/**
 * Carries out one effect of the therapy: a tone, a device action or a voice prompt. The relearn of
 * the ECG, the metronome request and the alarm trigger are raised when the step is stored.
 */
function runEffect(context: MachineContext, effect: TherapyEffect): void {
  if (isToneEffect(effect)) {
    runToneEffect(context, effect);
  } else if (isActionEffect(effect)) {
    runActionEffect(context, effect);
  } else if (isVoiceQueueEffect(effect)) {
    runVoiceEffect(context, effect);
  }
}

/**
 * Stores a step of the therapy, sets the next wake-up (one delayed `therapy.wake` for the next event
 * in time, replaced after every change) and queues the effects of the step in order: the sounds, the
 * device actions and the relearn of the ECG. The alarm triggers of the step go through the alarm
 * seam.
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before the step.
 * @param step - The step.
 * @param nowMs - The clock time.
 */
export function storeTherapy(
  queue: TherapyQueue,
  context: MachineContext,
  step: TherapyStep,
  nowMs: number,
): void {
  queue.assign({ therapy: step.state });
  queue.cancel(THERAPY_WAKE_ID);
  const due = therapyDeadline(step.state);
  if (due !== undefined) {
    queue.raise({ type: "therapy.wake" }, { id: THERAPY_WAKE_ID, delay: Math.max(0, due - nowMs) });
  }
  if (step.effects.some((effect) => effect.kind === "shockDelivered")) {
    // D3-ECG-050, EC07: a delivered shock starts a relearn of the ECG.
    queue.raise({ type: "ecg.shockDelivered" });
  }
  for (const effect of step.effects) {
    if (effect.kind === "alarm") {
      queue({ type: "applyAlarmTrigger", params: { trigger: effect.trigger } });
    } else if (effect.kind === "metronome") {
      // D3-AED-081, D3-AED-083: the metronome of 07 starts and stops by its own events (CP01, CP06).
      queue.raise({ type: effect.action === "start" ? "metronome.start" : "metronome.stop" });
    } else {
      queue(() => {
        runEffect(context, effect);
      });
    }
  }
}

/** Carries out one effect of the metronome. */
function runMetronomeEffect(context: MachineContext, effect: MetronomeEffect): void {
  const { sound } = context;
  switch (effect.kind) {
    case "beat":
      sound.playMetronome();
      return;
    case "ventilate":
      sound.play("voice-ventilate");
      return;
    case "dropVentilate":
      sound.stop("voice-ventilate");
      return;
    case "report":
      context.sendAction({
        type: "cprMetronome",
        on: effect.on,
        ...(effect.pattern?.kind === "ratio" ? { ratio: effect.pattern.ratio } : {}),
        ...(effect.pattern?.kind === "continuous" ? { continuous: true as const } : {}),
        ...(effect.patient === undefined ? {} : { patient: effect.patient }),
        at: sessionTimeAt(effect.atMs),
      });
      return;
  }
}

/**
 * Stores a step of the metronome, sets its wake-up for the next beat and queues the effects of the
 * step in order (CP01 to CP06).
 *
 * @param queue - The `enqueue` object of an `enqueueActions` action.
 * @param context - The context before the step.
 * @param step - The step.
 * @param nowMs - The clock time.
 */
export function storeMetronome(
  queue: TherapyQueue,
  context: MachineContext,
  step: MetronomeStep,
  nowMs: number,
): void {
  queue.assign({ metronome: step.state });
  queue.cancel(METRONOME_WAKE_ID);
  const due = metronomeDeadline(step.state);
  if (due !== undefined) {
    queue.raise(
      { type: "metronome.wake" },
      { id: METRONOME_WAKE_ID, delay: Math.max(0, due - nowMs) },
    );
  }
  for (const effect of step.effects) {
    queue(() => {
      runMetronomeEffect(context, effect);
    });
  }
}
