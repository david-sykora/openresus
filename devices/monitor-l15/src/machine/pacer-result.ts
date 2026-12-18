import { PACING_SET_MS } from "./constants.js";
import { intervalOf, pacingChangedEffect, pacingReportOf, sameReport } from "./pacer-state.js";
import { slotTimeMs } from "./pacer-timing.js";

import type { MachineContext } from "./context.js";
import type { MachineEffect } from "./effects.js";
import type { MachineEvent } from "./events.js";
import type { PacerContext } from "./pacer-context.js";

/**
 * The result of one step of the pacer: its new context and what the machine must do besides
 * (13-statechart, `pacer`). The steps are pure functions of the context; the actions of the
 * machine apply the result (`actions/pacer-actions.ts`).
 */

/** The ID of the delayed `timer.pulse` of the next slot, so that it can be cancelled. */
export const PULSE_TIMER_ID = "pulse";

/** The ID of the delayed `timer.alarmRepeat`. */
export const ALARM_REPEAT_TIMER_ID = "alarmRepeat";

/** The ID of the delayed `timer.pacingSet`. */
export const PACING_SET_TIMER_ID = "pacingSet";

/** The machine emits an effect: a tone, a log line or an action for the server. */
export interface EmitEffect {
  readonly kind: "emit";
  readonly effect: MachineEffect;
}

/** The machine raises an event to itself at once. */
export interface RaiseEffect {
  readonly kind: "raise";
  readonly event: MachineEvent;
}

/** The machine raises an event to itself after a delay; a timer of the same ID is replaced by the caller. */
export interface ScheduleEffect {
  readonly kind: "schedule";
  readonly event: MachineEvent;
  readonly id: string;
  readonly delayMs: number;
}

/** The machine cancels a delayed event. */
export interface CancelEffect {
  readonly kind: "cancel";
  readonly id: string;
}

/** Something the machine does as part of a step. */
export type PacerEffect = EmitEffect | RaiseEffect | ScheduleEffect | CancelEffect;

/** The new pacer context and the effects of a step. */
export interface PacerResult {
  readonly pacer: PacerContext;
  readonly effects: readonly PacerEffect[];
}

/**
 * The result of a step that changes nothing.
 *
 * @param context - The machine context.
 * @returns The same pacer context and no effect.
 */
export function unchanged(context: MachineContext): PacerResult {
  return { pacer: context.pacer, effects: [] };
}

/**
 * The effect that logs a line of the event log (`Pacing Started` and the others, L15-PAC-025).
 *
 * @param context - The machine context, for the clock.
 * @param text - The text of the line.
 * @returns The effect.
 */
export function logged(context: MachineContext, text: string): PacerEffect {
  return emitted({ type: "logEvent", text, atMs: context.clock.now() });
}

/**
 * The effect that raises an event to the machine itself.
 *
 * @param event - The event.
 * @returns The effect.
 */
export function raised(event: MachineEvent): PacerEffect {
  return { kind: "raise", event };
}

/**
 * The effect that emits a tone, a log line or an action.
 *
 * @param effect - The effect of the machine.
 * @returns The effect.
 */
export function emitted(effect: MachineEffect): PacerEffect {
  return { kind: "emit", effect };
}

/**
 * The effect that cancels a delayed event.
 *
 * @param id - The ID of the timer.
 * @returns The effect.
 */
export function cancelled(id: string): PacerEffect {
  return { kind: "cancel", id };
}

/**
 * The effect that schedules the electrodes-off tone repeat or the `Set` timer.
 *
 * @param id - The ID of the timer.
 * @param event - The timer event.
 * @param delayMs - The delay in milliseconds.
 * @returns The effects that replace a running timer of the same ID.
 */
export function restarted(
  id: string,
  event: "timer.alarmRepeat" | "timer.pacingSet" | "timer.pulse",
  delayMs: number,
): readonly PacerEffect[] {
  return [
    { kind: "cancel", id },
    { kind: "schedule", event: { type: event }, id, delayMs },
  ];
}

/**
 * The effects that make the timer of the next slot match the pacer: the delay is computed
 * from the epoch, so a late timer never moves the grid.
 *
 * @param pacer - The pacer context with its slots.
 * @param nowMs - Clock time in milliseconds.
 * @returns The effects that replace the timer of the next slot.
 */
export function slotTimer(pacer: PacerContext, nowMs: number): readonly PacerEffect[] {
  const delayMs = Math.max(0, slotTimeMs(pacer, intervalOf(pacer)) - nowMs);
  return restarted(PULSE_TIMER_ID, "timer.pulse", delayMs);
}

/**
 * Adds the `pacingChanged` report to a step when a reported value changed (L15-PAC-016):
 * the action goes to the server and the 10 s of `Pacing Set` start again. Nothing is sent when
 * nothing changed.
 *
 * @param context - The machine context before the step.
 * @param result - The result of the step without the report.
 * @returns The result with the report, the new `reported` and the restarted timer.
 */
export function withReport(context: MachineContext, result: PacerResult): PacerResult {
  const report = pacingReportOf({ ...context, pacer: result.pacer });
  if (sameReport(report, result.pacer.reported)) {
    return result;
  }
  const effects: PacerEffect[] = [
    ...result.effects,
    emitted(pacingChangedEffect(context, report)),
    ...(report.on
      ? restarted(PACING_SET_TIMER_ID, "timer.pacingSet", PACING_SET_MS)
      : [cancelled(PACING_SET_TIMER_ID)]),
  ];
  return { pacer: { ...result.pacer, reported: report }, effects };
}
