import { assertEvent } from "xstate";

import { base } from "../base-setup.js";

import type { Spo2Context } from "../../monitoring/index.js";
import type { MachineContext } from "../context.js";

/** The spo2 part of the monitoring state with changes. */
function withSpo2(context: MachineContext, change: Partial<Spo2Context>): Partial<MachineContext> {
  return { monitoring: { ...context.monitoring, spo2: { ...context.monitoring.spo2, ...change } } };
}

/** Actions of the spo2 region (L15-SPO-001 to L15-SPO-009). */
export const spo2Actions = {
  /** SP10, SP11: the area shows SpO2, so the menu opens on it (OQ-356). */
  showSpo2Parameter: base.assign(({ context }) => withSpo2(context, { parameter: "spo2" })),

  /** SP10: the area shows COHb, so the menu opens on it (OQ-356). */
  showCohbParameter: base.assign(({ context }) => withSpo2(context, { parameter: "cohb" })),

  /** SP10: the area shows MetHb, so the menu opens on it (OQ-356). */
  showMethbParameter: base.assign(({ context }) => withSpo2(context, { parameter: "methb" })),

  /** L15-SPO-006: a setting of the SpO2 area menu. */
  setSpo2Setting: base.assign(({ context, event }) => {
    assertEvent(event, "ui.spo2Setting");
    switch (event.setting) {
      case "volume":
        return withSpo2(context, { volume: Math.min(10, Math.max(0, Math.round(event.value))) });
      case "sensitivity":
        return withSpo2(context, { sensitivity: event.value });
      case "averaging":
        return withSpo2(context, { averagingS: event.value });
    }
  }),

  /** L15-SPO-002: the area went inactive 10 s after the sensor was missed. */
  markSpo2Inactive: base.assign(({ context }) => withSpo2(context, { inactive: true })),

  /** The sensor is back: the area is active again. */
  clearSpo2Inactive: base.assign(({ context }) => withSpo2(context, { inactive: false })),

  /** L15-SPO-005: the pulse was lost; the values dash after the averaging time. */
  markPulseLost: base.assign(({ context }) =>
    withSpo2(context, {
      pulseLostAtMs: context.monitoring.spo2.pulseLostAtMs ?? context.clock.now(),
    }),
  ),

  /** L15-SPO-005: a pulse is measured again. */
  clearPulseLost: base.assign(({ context }) => withSpo2(context, { pulseLostAtMs: undefined })),

  /** L15-SPO-008: a pulse beat sounds the pulse tone when its volume is above 0; the pitch follows the SpO2. */
  playSpo2Pulse: base.enqueueActions(({ context, enqueue }) => {
    if (context.monitoring.spo2.volume > 0) {
      const percent = context.patient?.vitals.spo2;
      enqueue.emit({
        type: "playTone",
        id: "tone-spo2-pulse",
        ...(percent === null || percent === undefined ? {} : { value: percent }),
      });
    }
  }),

  /** L15-SPO-009: ALARMS silences the advisory; the LED turns steady. */
  silenceAdvisory: base.assign(({ context }) => withSpo2(context, { advisorySilenced: true })),

  /** L15-SPO-009: the advisory is over; the next one sounds again. */
  resetAdvisorySilenced: base.assign(({ context }) =>
    withSpo2(context, { advisorySilenced: false }),
  ),
};
