import { stopLogText } from "../../metronome/metronome-log.js";
import { actionFieldsOf } from "../../metronome/metronome-pattern.js";
import { stepMetronome } from "../../metronome/metronome-step.js";
import { base } from "../base-setup.js";
import { metronomeEventOf, metronomeInputOf } from "../metronome-events.js";
import { sessionTimeOf } from "../session-time.js";
import { startTimer, stopTimer } from "../timers.js";

import type { MetronomeEffect, MetronomeToneEffect } from "../../metronome/metronome-effects.js";
import type { MachineContext } from "../context.js";
import type { MachineAction } from "../timers.js";

/** The action that raises the event of a tone: a tone starts or stops for the region `sound` (SN08, SN09). */
function toneActionOf(effect: MetronomeToneEffect): MachineAction {
  return base.raise(
    effect.on ? { type: "sound.tone", id: effect.id } : { type: "sound.toneStop", id: effect.id },
  );
}

/** The action that an effect of a step stands for. */
function actionOf(effect: MetronomeEffect, context: MachineContext): MachineAction {
  switch (effect.kind) {
    case "timer":
      return effect.delayMs === undefined
        ? stopTimer(effect.name)
        : startTimer(effect.name, effect.delayMs);
    case "tone":
      return toneActionOf(effect);
    case "volume":
      return base.raise({ type: "sound.volume", source: effect.source, volume: effect.volume });
    case "log":
      return base.emit({ type: "logEvent", text: effect.text, atMs: context.clock.now() });
    case "send":
      return base.emit({
        type: "sendAction",
        action: {
          type: "cprMetronome",
          ...actionFieldsOf(effect.mode),
          at: sessionTimeOf(context.clock),
        },
      });
  }
}

/** The actions of the region `metronome` (CP13 to CP25). */
export const metronomeActions = {
  /** Runs the pure step of the region for the event and applies its state and effects. */
  metronomeStep: base.enqueueActions(({ context, event, enqueue }) => {
    const metronomeEvent = metronomeEventOf(event);
    if (metronomeEvent === undefined) {
      return;
    }
    const step = stepMetronome(context.metronome, metronomeEvent, metronomeInputOf(context));
    enqueue.assign({ metronome: step.state });
    for (const effect of step.effects) {
      enqueue(actionOf(effect, context));
    }
  }),

  /**
   * CP20, C3-PWR-027, C3-CPR-021, X17: switching off ends the region, so a metronome that is on
   * stops with its own action and line before `powerChanged { on: false }`. `power.off` is never
   * raised, so the region stops itself in its exit. The tones and timers end with the mission
   * (`endMission`).
   */
  metronomeLeave: base.enqueueActions(({ context, enqueue }) => {
    const { mode, phase } = context.metronome;
    if (phase === "off" || mode === undefined) {
      return;
    }
    enqueue.emit({ type: "logEvent", text: stopLogText(mode), atMs: context.clock.now() });
    enqueue.emit({
      type: "sendAction",
      action: {
        type: "cprMetronome",
        ...actionFieldsOf(undefined),
        at: sessionTimeOf(context.clock),
      },
    });
  }),
};
