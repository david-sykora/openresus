import { assertEvent } from "xstate";

import { DEFAULT_CPR_SETTING, voiceTockOf } from "../../metronome/index.js";
import { base } from "../base-setup.js";
import { TOCK_MS } from "../constants.js";
import { initialMetronome } from "../metronome-context.js";
import { activeRatio, ratioTextOf } from "../metronome-schedule.js";
import { sessionTimeOf } from "../session-time.js";

import type { MessageParams } from "../../messages/index.js";
import type { CompressionRatio, CprSetting } from "../../metronome/index.js";
import type { MachineContext } from "../context.js";
import type { VoiceId } from "../effects.js";

/** The ID of the delayed `timer.tock`, so that it can be cancelled. */
export const TOCK_TIMER_ID = "tock";

/** The ventilation prompt of a ratio: one "ventilate" per ventilation (L15-CPR-003, L15-SND-001); none without ventilations. */
function ventilationVoiceOf(ratio: CompressionRatio): VoiceId | undefined {
  if (ratio.ventilations === 0) {
    return undefined;
  }
  return ratio.ventilations === 1 ? "voice-ventilate-once" : "voice-ventilate";
}

/** The parameters of the message `CPR: <setting> <ratio>` (L15-CPR-013); the screen translates the setting. */
function cprRatioParams(context: MachineContext, setting: CprSetting): MessageParams {
  return { setting, ratio: ratioTextOf(context, setting) };
}

/** A tock: the tone, the voice at the tock that starts it, and the next tock in 600 ms (ME10). */
const tockAt = (
  countOf: (context: MachineContext) => number,
): ReturnType<typeof base.enqueueActions> =>
  base.enqueueActions(({ context, enqueue }) => {
    const count = countOf(context);
    const ratio = activeRatio(context);
    const cycleStartedAtMs = count === 1 ? context.clock.now() : context.metronome.cycleStartedAtMs;
    enqueue.assign({
      metronome: { ...context.metronome, compressionCount: count, cycleStartedAtMs },
    });
    enqueue.emit({ type: "playTone", id: "tone-metronome-tock" });
    const voice = ventilationVoiceOf(ratio);
    if (voice !== undefined && count === voiceTockOf(ratio)) {
      enqueue.emit({ type: "playVoice", id: voice });
    }
    enqueue.raise({ type: "timer.tock" }, { id: TOCK_TIMER_ID, delay: TOCK_MS });
  });

/** ME07: the metronome stops; the message, the action and the log entry (the tocks stop with the state). */
const stopEffects = base.enqueueActions(({ context, enqueue }) => {
  enqueue.assign({
    metronome: { ...context.metronome, compressionCount: 0, cycleStartedAtMs: undefined },
  });
  enqueue.raise({ type: "msg.remove", key: "cprRatio" });
  enqueue.emit({
    type: "sendAction",
    action: {
      type: "cprMetronome",
      on: false,
      ratio: ratioTextOf(context, context.metronome.setting),
      at: sessionTimeOf(context.clock),
    },
  });
  enqueue.emit({ type: "logEvent", text: "Metronome off", atMs: context.clock.now() });
});

/** Actions of the metronome region (ME01 to ME12). */
export const metronomeActions = {
  /** ME01, ME02, ME08: starts with adult no airway at once; the message, the action and the log entry. */
  startMetronome: base.enqueueActions(({ context, enqueue }) => {
    enqueue.assign({ metronome: initialMetronome() });
    enqueue.emit({
      type: "sendAction",
      action: {
        type: "cprMetronome",
        on: true,
        ratio: ratioTextOf(context, DEFAULT_CPR_SETTING),
        at: sessionTimeOf(context.clock),
      },
    });
    enqueue.emit({ type: "logEvent", text: "Metronome on", atMs: context.clock.now() });
    enqueue.raise({
      type: "msg.add",
      key: "cprRatio",
      params: cprRatioParams(context, DEFAULT_CPR_SETTING),
    });
  }),

  /** ME01, ME03: opens the `CPR Metronome` menu (SC-073) with the active setting highlighted. */
  openCprMenu: base.raise({ type: "ui.open", id: "cpr" }),

  /** Entry of `running.compressions` (ME01, ME12): the first tock of a cycle sounds at once. */
  firstTock: tockAt(() => 1),

  /** ME10: the next tock of the cycle. */
  nextTock: tockAt((context) => context.metronome.compressionCount + 1),

  /** ME05: the ratio changes; the message is renewed, the action sent and the change logged. */
  changeSetting: base.enqueueActions(({ context, event, enqueue }) => {
    assertEvent(event, "cpr.select");
    if (event.setting === "stop") {
      return;
    }
    enqueue.assign({ metronome: { ...context.metronome, setting: event.setting } });
    enqueue.emit({
      type: "sendAction",
      action: {
        type: "cprMetronome",
        on: true,
        ratio: ratioTextOf(context, event.setting),
        at: sessionTimeOf(context.clock),
      },
    });
    enqueue.emit({ type: "logEvent", text: "Age-airway changed", atMs: context.clock.now() });
    enqueue.raise({
      type: "msg.add",
      key: "cprRatio",
      params: cprRatioParams(context, event.setting),
    });
  }),

  /** ME07: the metronome stops. */
  stopMetronome: stopEffects,

  /** ME09: the tocks and the ventilation voice stop; the message stays and no cycle is in progress (L15-AED-023). */
  silenceMetronome: base.enqueueActions(({ context, enqueue }) => {
    enqueue.emit({ type: "stopVoice" });
    enqueue.assign({ metronome: { ...context.metronome, cycleStartedAtMs: undefined } });
  }),
};
