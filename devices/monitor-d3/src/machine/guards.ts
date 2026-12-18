import { remainingMs } from "@openresus/device-sdk/alarms";

import { isCategoryLocked } from "../aed/aed-model.js";
import { depletedHolds, powerAvailable, powerReturnedAfterDepletion } from "../power/battery.js";
import { keepsSettings } from "../power/retention.js";
import { serviceFlashes } from "../power/service-indicator.js";
import { asksFor } from "./access.js";
import { settledAlarmsOf, settledSignalsOf } from "./actions/alarm-state-actions.js";
import { neighbourOf } from "./mode-knob.js";

import type { ContextArgs, MachineContext } from "./context.js";
import type { ModePosition, MonitorD3Event } from "./events.js";

/** What a guard of the machine reads: the context and the event. */
interface ContextEventArgs extends ContextArgs {
  readonly event: MonitorD3Event;
}

/** The parameter of the guards that compare a knob position. */
export interface PositionParams {
  readonly position: ModePosition;
}

/** Whether power is available (the guard `power` of 03, D3-PWR-030). */
function hasPower({ context }: ContextArgs): boolean {
  return powerAvailable(context.battery, context.mains);
}

/** Whether the restart after a loss of power is less than 60 s after it (the guard `recent`, D3-PWR-034). */
function isRecent({ context }: ContextArgs): boolean {
  return context.lossAt !== undefined && keepsSettings(context.lossAt, context.clock.now());
}

/**
 * Whether the device restarts by itself in `noPower` (PW15 to PW17, D3-PWR-033): power is available,
 * the knob is at a mode position, and after the automatic switch-off only mains or a charge above 2 %
 * counts (the guard `depletedOff`).
 */
function mayRestart(args: ContextArgs): boolean {
  const { context } = args;
  return (
    hasPower(args) &&
    context.knob !== "off" &&
    (!context.depletedOff || powerReturnedAfterDepletion(context.battery, context.mains))
  );
}

/** Whether the flashing condition of `ledService` holds in the context (D3-PWR-062). */
function serviceHolds(context: MachineContext): boolean {
  return serviceFlashes(
    context.battery,
    context.mains,
    context.profile.alarms.noBatteryStatusIndicator,
  );
}

/** The named guards of the machine. */
export const machineGuards = {
  /** The guard `power` of 03 (D3-PWR-030). */
  power: hasPower,

  /** PW14: power is no longer available. */
  powerLost: (args: ContextArgs): boolean => !hasPower(args),

  /** PW15: the restart keeps the settings (less than 60 s after the loss). */
  restartsKept: (args: ContextArgs): boolean => mayRestart(args) && isRecent(args),

  /** PW16, PW17: the restart takes the profile (60 s or more after the loss, or no loss). */
  restartsFresh: (args: ContextArgs): boolean => mayRestart(args) && !isRecent(args),

  /** PW19: the depleted condition holds (D3-PWR-045). */
  depletedHolds: ({ context }: ContextArgs): boolean =>
    depletedHolds(context.battery, context.mains),

  /** PW20: the depleted condition no longer holds. */
  depletedEnded: ({ context }: ContextArgs): boolean =>
    !depletedHolds(context.battery, context.mains),

  /** Whether the knob is at the position of the parameter (the start-up goes into the knob's mode, D3-PWR-015). */
  knobAt: ({ context }: ContextArgs, params: PositionParams): boolean =>
    context.knob === params.position,

  /** Whether the position of the `knob.changed` event is the parameter. */
  changedTo: ({ event }: ContextEventArgs, params: PositionParams): boolean =>
    event.type === "knob.changed" && event.position === params.position,

  /** KN10: the `knob.changed` event goes to the position of the parameter and the device enters that mode at once (access `direct`, or a mode that never asks). */
  changesTo: ({ context, event }: ContextEventArgs, params: PositionParams): boolean =>
    event.type === "knob.changed" &&
    event.position === params.position &&
    !asksFor(event.position, context.profile),

  /** PW24, D3-PWR-070: the `knob.changed` event goes to Manual Defib or Pacer and the access asks first. */
  turnAsksAccess: ({ context, event }: ContextEventArgs): boolean =>
    event.type === "knob.changed" && asksFor(event.position, context.profile),

  /** PW03, PW10, D3-PWR-070: the knob is at Manual Defib or Pacer when the main screen appears and the access asks first. */
  knobAsksAccess: ({ context }: ContextArgs): boolean => asksFor(context.knob, context.profile),

  /** D3-PWR-072: the granted access is the one the dialog asked for (the knob is still at that mode). */
  accessGrantedFor: ({ context, event }: ContextEventArgs, params: PositionParams): boolean =>
    event.type === "access.granted" &&
    event.mode === params.position &&
    context.knob === params.position &&
    context.dialog !== undefined,

  /** Whether the `knob.changed` event goes to a mode position, not to `off`. */
  changedToMode: ({ event }: ContextEventArgs): boolean =>
    event.type === "knob.changed" && event.position !== "off",

  /** Whether the knob is at `off` (the end of the closing phase, PW12). */
  knobAtOff: ({ context }: ContextArgs): boolean => context.knob === "off",

  /** KN01, D3-CTL-064: a turn to the position the knob already has does nothing. */
  positionDiffers: ({ context, event }: ContextEventArgs): boolean =>
    event.type === "modeKnob.turn" && event.position !== context.knob,

  /** D3-CTL-063: a rotate beyond `manual` or `aed` does nothing. */
  canRotate: ({ context, event }: ContextEventArgs): boolean =>
    event.type === "modeKnob.rotate" && neighbourOf(context.knob, event.delta) !== undefined,

  /** PW09: the count is above 1. */
  countAboveOne: ({ context }: ContextArgs): boolean => context.countdown > 1,

  /** D3-PWR-083: a different category than the one in force. */
  categoryDiffers: ({ context, event }: ContextEventArgs): boolean =>
    event.type === "category.set" &&
    event.category !== context.traineeSettings.category &&
    !isCategoryLocked(context.therapy.aed?.phase),

  /** D3-PWR-062: the flashing of `ledService` starts. */
  serviceStarts: ({ context }: ContextArgs): boolean =>
    serviceHolds(context) && context.serviceFlashFrom === undefined,

  /** D3-PWR-062: the flashing of `ledService` ends. */
  serviceEnds: ({ context }: ContextArgs): boolean =>
    !serviceHolds(context) && context.serviceFlashFrom !== undefined,

  /** AP05, D3-ALM-134: a running pause has run out; the next microstep ends it, whichever event came first. */
  pauseDue: ({ context }: ContextArgs): boolean =>
    context.alarms.running &&
    context.alarmState.pause.status === "running" &&
    remainingMs(context.alarmState.pause, context.clock.now()) <= 0,

  /** D3-ALM-111, D3-ALM-127: the lamp level or the alarm state is not as the presentation says; the memory follows and ends the loop. */
  alarmSignalsUnsettled: ({ context }: ContextArgs): boolean =>
    settledSignalsOf(context) !== context.alarmSignals,

  /** D3-ALM-007, D3-ALM-009: the alarms are not as the facts, the settings and the clock now say; the settling makes them so and ends the loop. */
  alarmsUnsettled: ({ context }: ContextArgs): boolean =>
    settledAlarmsOf(context) !== context.alarms,
};
