import type { PatientSnapshot } from "@openresus/protocol";

import { HEART_FLASH_MS } from "../../monitoring/ecg-beats.js";
import { base } from "../base-setup.js";
import { startTimer, stopTimer } from "../timers.js";

import type { ChannelEffect } from "../../monitoring/channel-effects.js";
import type { MonitoringState } from "../../monitoring/channel-state.js";
import type { MachineContext } from "../context.js";
import type { MachineEvent } from "../machine-event.js";
import type { MachineAction } from "../timers.js";

/** What a step of a channel changes in the machine. */
export interface ChannelResult {
  readonly monitoring: MonitoringState;
  readonly effects: readonly ChannelEffect[];
  /** The new patient snapshot when the step is the one that stores it. */
  readonly patient?: PatientSnapshot;
}

/** Computes the step of a channel for an event. */
export type ChannelCompute = (context: MachineContext, event: MachineEvent) => ChannelResult;

/** The heart symbol of a pleth pulse lights in the SpO2 colour (SP11). */
function withHeart(
  monitoring: MonitoringState,
  effects: readonly ChannelEffect[],
): MonitoringState {
  const heart = effects.find((effect) => effect.kind === "heart");
  return heart === undefined
    ? monitoring
    : { ...monitoring, ecg: { ...monitoring.ecg, heart: heart.symbol } };
}

/** The event a text, a raise or a tone effect stands for; the other effects raise none. */
function eventOfEffect(effect: ChannelEffect): MachineEvent | undefined {
  switch (effect.kind) {
    case "message":
      return effect.add
        ? {
            type: "msg.add",
            key: effect.key,
            ...(effect.params === undefined ? {} : { params: effect.params }),
          }
        : { type: "msg.remove", key: effect.key };
    case "raise":
      return { type: effect.event };
    case "tone":
      return {
        type: "sound.tone",
        id: "tone-qrs",
        ...(effect.pitchHz === undefined ? {} : { pitchHz: effect.pitchHz }),
      };
    case "timer":
    case "heart":
      return undefined;
  }
}

/** The timer action an effect stands for: a timer effect, and the 200 ms of a heart symbol. */
function timerOfEffect(effect: ChannelEffect): MachineAction | undefined {
  if (effect.kind === "heart") {
    return startTimer("heartFlash", HEART_FLASH_MS);
  }
  if (effect.kind !== "timer") {
    return undefined;
  }
  return effect.delayMs === undefined
    ? stopTimer(effect.name)
    : startTimer(effect.name, effect.delayMs);
}

/**
 * An action that runs a pure step of a channel and applies it: the new state of the channel goes
 * into the context, its texts, raised events and tones into the machine, its timers on the clock.
 * The steps are pure functions of the context and the event, tested without the machine (04
 * "Transitions").
 *
 * @param compute - The step.
 * @returns The action.
 */
export function channelAction(compute: ChannelCompute): MachineAction {
  return base.enqueueActions(({ context, event, enqueue }) => {
    const result = compute(context, event);
    enqueue.assign({
      monitoring: withHeart(result.monitoring, result.effects),
      ...(result.patient === undefined ? {} : { patient: result.patient }),
    });
    for (const effect of result.effects) {
      const raised = eventOfEffect(effect);
      if (raised !== undefined) {
        enqueue.raise(raised);
      }
      const timer = timerOfEffect(effect);
      if (timer !== undefined) {
        enqueue(timer);
      }
    }
  });
}
