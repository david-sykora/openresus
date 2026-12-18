import { enqueueActions } from "xstate";

import { signalsMemoryAfter } from "../../alarm/alarm-lamp.js";
import { settleAlarms } from "../../alarm/alarm-runtime.js";
import { applyTrigger } from "../../alarm/alarm-trigger.js";
import { entryOf } from "../../lookup.js";
import { alarmFactsOf } from "../alarm-facts.js";
import { alarmPresentationOf } from "../alarm-view.js";
import { pacerLeadOffIn } from "../pacer-selectors.js";

import type { AlarmModeName, AlarmStateTrigger } from "../../alarm/alarm-state.js";
import type { TriggerRequest, TriggerWorld } from "../../alarm/alarm-trigger.js";
import type { MachineContext } from "../context.js";
import type { MonitorD3Event } from "../events.js";
import type { EventObject } from "xstate";

/**
 * The parameter of the action that applies a trigger of the `AP` table of 05: the event, a new
 * volume for `volume.set`, or the `Alarm Reset` key (`press.reset`, AL07 to AL10, AL14).
 */
export interface AlarmTriggerParams {
  readonly trigger: AlarmStateTrigger;
  readonly volume?: number;
}

/** The call that raises the action `applyAlarmTrigger` from an `enqueueActions` action. */
export interface AlarmTriggerCall {
  readonly type: "applyAlarmTrigger";
  readonly params: AlarmTriggerParams;
}

/** The mode a `mode.<name>` trigger names; the other triggers name none. */
const MODE_OF_TRIGGER: Readonly<Record<AlarmStateTrigger, AlarmModeName | undefined>> = {
  "lampTest.end": undefined,
  "mode.monitor": "monitor",
  "mode.manual": "manual",
  "mode.aed": "aed",
  "mode.pacer": "pacer",
  "sync.entered": undefined,
  "sync.exited": undefined,
  "press.pause": undefined,
  "timer.pause": undefined,
  "volume.set": undefined,
  "press.reset": undefined,
  "power.off": undefined,
};

function triggerModeOf(trigger: AlarmStateTrigger): AlarmModeName | undefined {
  return entryOf(MODE_OF_TRIGGER, trigger);
}

function worldOf(context: MachineContext, trigger: AlarmStateTrigger): TriggerWorld {
  return {
    slice: context.alarmState,
    runtime: context.alarms,
    settings: context.traineeSettings.alarms,
    profileVolume: context.profile.alarms.volume,
    mode: triggerModeOf(trigger) ?? context.mode,
    pacerLeadOff: pacerLeadOffIn(context),
    nowMs: context.clock.now(),
  };
}

function requestOf(params: AlarmTriggerParams): TriggerRequest {
  return params.trigger === "press.reset"
    ? { trigger: "press.reset" }
    : {
        trigger: params.trigger,
        ...(params.volume === undefined ? {} : { volume: params.volume }),
      };
}

/**
 * The context change of a trigger, used by the action `applyAlarmTrigger` only: every call site
 * (lamp test end, mode entry, sync, the Alarm Pause key, the pause end, the volume, the `Alarm
 * Reset` key and the switch-off) raises that action, so it is the one writer of `alarmState`,
 * besides the fresh state of a new mission. The mode after the trigger is the mode it names, or
 * else the mode in force.
 *
 * @param context - The context before the trigger.
 * @param params - The event of the `AP` table.
 * @returns The change to assign; empty when nothing changes.
 */
function alarmTriggerChange(
  context: MachineContext,
  params: AlarmTriggerParams,
): Partial<MachineContext> {
  const result = applyTrigger(worldOf(context, params.trigger), requestOf(params));
  const settings = result.settings === context.traineeSettings.alarms;
  return {
    ...(result.slice === context.alarmState ? {} : { alarmState: result.slice }),
    ...(result.runtime === context.alarms ? {} : { alarms: result.runtime }),
    ...(settings
      ? {}
      : { traineeSettings: { ...context.traineeSettings, alarms: result.settings } }),
  };
}

/** The alarms of the context settled at the time of the clock (D3-ALM-007, D3-ALM-009). */
export function settledAlarmsOf(context: MachineContext): MachineContext["alarms"] {
  return settleAlarms(context.alarms, {
    facts: alarmFactsOf({ context }),
    settings: context.traineeSettings.alarms,
    slice: context.alarmState,
    nowMs: context.clock.now(),
  });
}

/** The memory of the lamp and of the alarm state settled at the time of the clock (D3-ALM-111, D3-ALM-127); the same object while nothing changed. */
export function settledSignalsOf(context: MachineContext): MachineContext["alarmSignals"] {
  const nowMs = context.clock.now();
  return signalsMemoryAfter(
    context.alarmSignals,
    alarmPresentationOf({ context }, nowMs),
    context.alarms.running,
    nowMs,
  );
}

/** An action that takes the trigger as its parameter (the generics are fixed as for the input actions). */
const alarmAction = enqueueActions<
  MachineContext,
  MonitorD3Event,
  AlarmTriggerParams,
  MonitorD3Event,
  never,
  never,
  never,
  never,
  EventObject
>;

/** The actions of the alarm state and of the alarms (05, "Alarm states", "Transitions"). */
export const alarmStateActions = {
  /** AP01 to AP19, AL07 to AL17: the state, the pause, the instances and the volume follow the trigger. */
  applyAlarmTrigger: alarmAction(({ context, enqueue }, params: AlarmTriggerParams) => {
    enqueue.assign(alarmTriggerChange(context, params));
  }),
};
