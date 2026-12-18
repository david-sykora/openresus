import { assertEvent } from "xstate";

import { formatCounter } from "../../messages/index.js";
import { APNEA_AFTER_MS, addBreath } from "../../monitoring/index.js";
import { base } from "../base-setup.js";
import { APNEA_TICK_MS, CO2_INIT_MS } from "../constants.js";
import { updateMessageParams } from "../message-state.js";

import type { Co2Context } from "../../monitoring/index.js";
import type { MachineContext } from "../context.js";

/** The co2 part of the monitoring state with changes. */
function withCo2(context: MachineContext, change: Partial<Co2Context>): Partial<MachineContext> {
  return { monitoring: { ...context.monitoring, co2: { ...context.monitoring.co2, ...change } } };
}

/** Whole seconds from a time to now, for the no-breath counter. */
function secondsSince(context: MachineContext, sinceMs: number): number {
  return Math.floor((context.clock.now() - sinceMs) / 1000);
}

/** Actions of the co2 region (L15-CO2-001 to L15-CO2-007). */
export const co2Actions = {
  /** L15-CO2-003: the scale of the CO2 area. */
  setCo2Scale: base.assign(({ context, event }) => {
    assertEvent(event, "ui.co2Scale");
    return withCo2(context, { scale: event.scale });
  }),

  /** L15-CO2-001, OQ-224: initialisation starts when the line is attached and takes 18 s. */
  startCo2Init: base.assign(({ context }) => ({
    modules: { ...context.modules, co2AtMs: context.clock.now() + CO2_INIT_MS },
  })),

  /** L15-CO2-004: the no-breath time counts from the start of monitoring and from each breath; the 30 s timer starts. */
  startApneaWatch: base.enqueueActions(({ context, enqueue }) => {
    enqueue.cancel("apnea");
    enqueue.cancel("apneaTick");
    enqueue.raise({ type: "timer.apnea" }, { id: "apnea", delay: APNEA_AFTER_MS });
    enqueue.assign(withCo2(context, { apneaSinceMs: context.clock.now() }));
  }),

  /** L15-CO2-004: monitoring stops; the watch and its message go. */
  stopApneaWatch: base.enqueueActions(({ context, enqueue }) => {
    enqueue.cancel("apnea");
    enqueue.cancel("apneaTick");
    enqueue.raise({ type: "msg.remove", key: "alarmNoBreath" });
    enqueue.assign(withCo2(context, { apneaSinceMs: undefined }));
  }),

  /** L15-CO2-002: a breath; the breaths of the EtCO2 window and the RR average are kept. */
  recordBreath: base.assign(({ context, event }) => {
    assertEvent(event, "co2.breath");
    return withCo2(context, {
      breaths: addBreath(context.monitoring.co2.breaths, {
        startedAtMs: event.startedAtMs,
        peakMmHg: event.peakMmHg,
        detectedAtMs: context.clock.now(),
      }),
    });
  }),

  /** L15-CO2-004: 30 s without a breath; `Alarm Apnea 0:30` and its counter. */
  showApnea: base.enqueueActions(({ context, enqueue }) => {
    const since = context.monitoring.co2.apneaSinceMs;
    const seconds = since === undefined ? APNEA_AFTER_MS / 1000 : secondsSince(context, since);
    enqueue.raise({
      type: "msg.add",
      key: "alarmNoBreath",
      params: { counter: formatCounter(seconds) },
    });
    enqueue.raise({ type: "timer.apneaTick" }, { id: "apneaTick", delay: APNEA_TICK_MS });
  }),

  /** L15-CO2-004: the counter of the message advances; the message keeps its place. */
  tickApnea: base.enqueueActions(({ context, enqueue }) => {
    const since = context.monitoring.co2.apneaSinceMs;
    if (since === undefined) {
      return;
    }
    enqueue.assign({
      messages: updateMessageParams(context.messages, "alarmNoBreath", {
        counter: formatCounter(secondsSince(context, since)),
      }),
    });
    enqueue.raise({ type: "timer.apneaTick" }, { id: "apneaTick", delay: APNEA_TICK_MS });
  }),
};
