import {
  MONITOR_L15_MAX_PACING_RATE_PPM,
  MONITOR_L15_MIN_PACING_RATE_PPM,
} from "@openresus/protocol";

import {
  PACER_CURRENT_STEP_MA,
  PACER_DIAL_STEP,
  PACER_MAX_CURRENT_MA,
  PACER_RATE_STEP_PPM,
} from "./constants.js";
import { padsOn } from "./guards.js";
import {
  ALARM_REPEAT_TIMER_ID,
  cancelled,
  logged,
  raised,
  slotTimer,
  unchanged,
  withReport,
} from "./pacer-result.js";
import { intervalOf } from "./pacer-state.js";
import {
  escapeIntervalMs,
  lastSlotMs,
  slotsAfterIntervalChange,
  steppedWithin,
} from "./pacer-timing.js";

import type { MachineContext } from "./context.js";
import type { MachineEvent } from "./events.js";
import type { DialogLabel, PacerContext } from "./pacer-context.js";
import type { PacerEffect, PacerResult } from "./pacer-result.js";

/**
 * The steps of the pacer that change what the trainee sets: RATE, CURRENT, the speed dial in the
 * pacing dialog, the label of the dialog and PAUSE (PC05 to PC08, PC12, PC13).
 */

/** The signed step of RATE or CURRENT up or down, or of a detent of the speed dial (+1 or -1). */
function directionOf(event: MachineEvent): 1 | -1 {
  if (event.type === "dial.rotate") {
    return event.delta;
  }
  return event.type === "press.rateUp" || event.type === "press.currentUp" ? 1 : -1;
}

/**
 * Restarts the pulse grid after the escape interval changed.
 *
 * @param pacer - The pacer before the change.
 * @param changed - The pacer after the change of rate or PAUSE, still with the old slots.
 * @param nowMs - Clock time in milliseconds.
 * @returns The changed pacer with the new slots.
 */
function withRestartedSlots(
  pacer: PacerContext,
  changed: PacerContext,
  nowMs: number,
): PacerContext {
  const slots = slotsAfterIntervalChange(
    lastSlotMs(pacer, intervalOf(pacer)),
    escapeIntervalMs(changed.rateBpm, changed.paused),
    nowMs,
  );
  return { ...changed, ...slots };
}

function withRate(context: MachineContext, rateBpm: number): PacerResult {
  const { pacer } = context;
  if (rateBpm === pacer.rateBpm) {
    return unchanged(context);
  }
  const nowMs = context.clock.now();
  const next = withRestartedSlots(pacer, { ...pacer, rateBpm }, nowMs);
  return withReport(context, {
    pacer: next,
    effects: [logged(context, "Pacing Changed"), ...slotTimer(next, nowMs)],
  });
}

/** L15-PAC-011: the current cannot be raised while the pads are off the patient. */
function withCurrent(context: MachineContext, currentMa: number): PacerResult {
  const { pacer } = context;
  const rises = currentMa > pacer.currentMa;
  if (currentMa === pacer.currentMa || (rises && !padsOn(context))) {
    return unchanged(context);
  }
  const startsPacing = pacer.currentMa === 0;
  const effects: PacerEffect[] = [
    logged(context, startsPacing ? "Pacing Started" : "Pacing Changed"),
    ...(currentMa > 0
      ? [cancelled(ALARM_REPEAT_TIMER_ID), raised({ type: "msg.remove", key: "pacingStopped" })]
      : []),
  ];
  return withReport(context, { pacer: { ...pacer, currentMa }, effects });
}

/**
 * RATE up or down (PC05): steps the rate by 10, clamped; with the label on `Current` it
 * only switches the label.
 *
 * @param context - The machine context.
 * @param event - `press.rateUp` or `press.rateDown`.
 * @returns The step.
 */
export function pressRate(context: MachineContext, event: MachineEvent): PacerResult {
  const { pacer } = context;
  if (pacer.dialogLabel === "current") {
    return { pacer: { ...pacer, dialogLabel: "rate" }, effects: [] };
  }
  return pressRateWithoutDialog(context, event);
}

/**
 * RATE with the `noElectrodes` panel showing (control matrix): steps the rate; the dialog label stays.
 *
 * @param context - The machine context.
 * @param event - `press.rateUp` or `press.rateDown`.
 * @returns The step.
 */
export function pressRateWithoutDialog(context: MachineContext, event: MachineEvent): PacerResult {
  return withRate(
    context,
    steppedWithin(
      context.pacer.rateBpm,
      directionOf(event) * PACER_RATE_STEP_PPM,
      MONITOR_L15_MIN_PACING_RATE_PPM,
      MONITOR_L15_MAX_PACING_RATE_PPM,
    ),
  );
}

/**
 * CURRENT up or down (PC06, PC07, OQ-152): with the label on `Rate` it only switches the label;
 * else it steps the current by 10, clamped.
 *
 * @param context - The machine context.
 * @param event - `press.currentUp` or `press.currentDown`.
 * @returns The step.
 */
export function pressCurrent(context: MachineContext, event: MachineEvent): PacerResult {
  const { pacer } = context;
  if (pacer.dialogLabel === "rate") {
    return { pacer: { ...pacer, dialogLabel: "current" }, effects: [] };
  }
  const current = steppedWithin(
    pacer.currentMa,
    directionOf(event) * PACER_CURRENT_STEP_MA,
    0,
    PACER_MAX_CURRENT_MA,
  );
  return withCurrent(context, current);
}

/**
 * A detent of the speed dial in the pacing dialog (PC08): the shown value changes by 5, clamped.
 *
 * @param context - The machine context.
 * @param event - `dial.rotate`.
 * @returns The step.
 */
export function turnDial(context: MachineContext, event: MachineEvent): PacerResult {
  const { pacer } = context;
  const delta = directionOf(event) * PACER_DIAL_STEP;
  return pacer.dialogLabel === "rate"
    ? withRate(
        context,
        steppedWithin(
          pacer.rateBpm,
          delta,
          MONITOR_L15_MIN_PACING_RATE_PPM,
          MONITOR_L15_MAX_PACING_RATE_PPM,
        ),
      )
    : withCurrent(context, steppedWithin(pacer.currentMa, delta, 0, PACER_MAX_CURRENT_MA));
}

/**
 * RATE or CURRENT with the pacer line showing (PC11, OQ-152): the dialog opens on the pressed
 * parameter at its value; the key does not step.
 *
 * @param label - The parameter that was pressed.
 * @returns The step.
 */
export function openDialogOn(label: DialogLabel): (context: MachineContext) => PacerResult {
  return (context) => ({ pacer: { ...context.pacer, dialogLabel: label }, effects: [] });
}

/**
 * PAUSE pressed or released (PC12, PC13): the pacer paces at a quarter of the set rate while it is held.
 *
 * @param paused - PAUSE is held after the step.
 * @returns The step.
 */
export function holdPause(paused: boolean): (context: MachineContext) => PacerResult {
  return (context) => {
    const { pacer } = context;
    if (pacer.paused === paused) {
      return unchanged(context);
    }
    const nowMs = context.clock.now();
    const next = withRestartedSlots(pacer, { ...pacer, paused }, nowMs);
    return withReport(context, {
      pacer: next,
      effects: [...(paused ? [logged(context, "Pacing Paused")] : []), ...slotTimer(next, nowMs)],
    });
  };
}
