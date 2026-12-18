import { highestPriority, rankAlarms, remainingMs } from "@openresus/device-sdk/alarms";
import type { AlarmInstance, AlarmPriority, AlarmStatus } from "@openresus/device-sdk/alarms";

import { ALARM_S_VOLUME, isAlarmId, specOfAlarm } from "./alarm-catalogue.js";
import { arePhysiologicalAlarmsPresented, isAlarmResetOffered } from "./alarm-state.js";
import { pacerFactHolds } from "./alarm-technical.js";
import { classOfAlarm } from "./alarm-transitions.js";

import type { MessageKey } from "../messages/message-catalogue.js";
import type { AlarmClass, AlarmId, AlarmKind, AlarmLevel, ParaRowId } from "./alarm-catalogue.js";
import type { AlarmFacts } from "./alarm-facts.js";
import type { AckSource, AlarmRuntime } from "./alarm-runtime.js";
import type { AlarmSettings } from "./alarm-settings.js";
import type { AlarmStateName, AlarmStateSlice } from "./alarm-state.js";

/** One alarm of the presentation selector: the screen draws it and the sound engine sounds it. */
export interface PresentedAlarm {
  readonly id: AlarmId;
  /** The text of the message now (the lead-off and NIBP texts follow the condition); `undefined` without an area message. */
  readonly messageKey: MessageKey | undefined;
  readonly kind: AlarmKind;
  /** The level of 05 (the SDK priority, D3-ALM-002); an active alarm takes a new level at once (D3-ALM-007). */
  readonly priority: AlarmLevel;
  readonly alarmClass: AlarmClass | undefined;
  readonly status: AlarmStatus;
  /** The source of the acknowledgement: `reset` or `state`; `undefined` for an alarm that is not acknowledged. */
  readonly ackSource: AckSource | undefined;
  readonly activeSinceMs: number;
  /** The time the alarm was last triggered: the time a latched message shows (D3-ALM-096). */
  readonly lastTriggeredMs: number;
  readonly row: ParaRowId | undefined;
  /** The alarm is shown by its kind in the alarm state (D3-ALM-131 to D3-ALM-138). */
  readonly presented: boolean;
  /** Its tone may sound (D3-ALM-131 to D3-ALM-138, D3-ALM-153). */
  readonly audible: boolean;
  /** Its message is in the physiological alarm area after the exclusive rule (D3-ALM-066). */
  readonly inPhysArea: boolean;
  /** A cleared class B alarm: its message is a prompt (D3-ALM-094). */
  readonly prompt: boolean;
  /** The message shows `√` (D3-ALM-095). */
  readonly ackMark: boolean;
  readonly exclusive: boolean;
  /** The volume of its tone: the session volume, `ALARM_S_VOLUME` for a special alarm (D3-ALM-078). */
  readonly volume: number;
}

/** The running pause (D3-ALM-132). */
export interface PauseView {
  readonly running: boolean;
  /** The time left in ms; 0 without a pause. */
  readonly remainingMs: number;
}

/** What the screen and the sound engine read of the alarms. */
export interface AlarmPresentation {
  readonly state: AlarmStateName;
  readonly pause: PauseView;
  /** `soft3` reads `Alarm Reset` (D3-ALM-160). */
  readonly resetOffered: boolean;
  /** The reset symbol is pending (D3-ALM-101, D3-ALM-163). */
  readonly resetPending: boolean;
  /** The session alarm volume (D3-ALM-150). */
  readonly volume: number;
  readonly ecgLeadOffLevel: AlarmLevel;
  readonly spo2SensorOffLevel: AlarmLevel;
  /** Every alarm that has started, ranked by level, newest first (D3-ALM-091). */
  readonly alarms: readonly PresentedAlarm[];
  /** The highest level among the presented alarms (D3-ALM-008, for the lamp). */
  readonly highestPresented: AlarmLevel | undefined;
  /** The highest level among the audible alarms (D3-ALM-008, for the tone). */
  readonly highestAudible: AlarmLevel | undefined;
}

/** What the selector reads. */
export interface PresentationInput {
  readonly runtime: AlarmRuntime;
  readonly slice: AlarmStateSlice;
  readonly settings: AlarmSettings;
  readonly facts: AlarmFacts;
  readonly nowMs: number;
}

function levelOf(priority: AlarmPriority): AlarmLevel {
  return priority === "informational" ? "low" : priority;
}

function textKeyOf(id: AlarmId, facts: AlarmFacts): MessageKey | undefined {
  if (id === "ecgLeadOff") {
    return facts.leadOff ?? "ecgLeadOff";
  }
  if (id === "nibpFailure") {
    return facts.nibpCondition ?? "nibpMeasureFailed";
  }
  return specOfAlarm(id).messageKeys.at(0);
}

/** The flags of one alarm that depend on its kind, its status and the alarm state. */
interface Flags {
  readonly presented: boolean;
  readonly audible: boolean;
  readonly prompt: boolean;
}

function physiologicalFlags(status: AlarmStatus, state: AlarmStateName): Flags {
  const shown = status === "active" || status === "acknowledged" || status === "latched";
  const presented =
    shown && arePhysiologicalAlarmsPresented({ name: state, pause: { status: "none" } });
  return {
    presented,
    audible: presented && state === "normal" && status !== "acknowledged",
    prompt: false,
  };
}

function technicalFlags(
  status: AlarmStatus,
  alarmClass: AlarmClass | undefined,
  state: AlarmStateName,
): Flags {
  const prompt = status === "deactivated" && alarmClass === "B";
  return {
    presented: status === "active" || status === "acknowledged" || prompt,
    audible: status === "active" && state === "normal",
    prompt,
  };
}

function specialFlags(id: AlarmId, facts: AlarmFacts): Flags {
  const hidden = id === "batteryDepleted" && facts.mode === "aed";
  return { presented: !hidden, audible: !hidden, prompt: false };
}

function flagsOf(
  id: AlarmId,
  instance: AlarmInstance,
  alarmClass: AlarmClass | undefined,
  state: AlarmStateName,
  facts: AlarmFacts,
): Flags {
  switch (specOfAlarm(id).kind) {
    case "phys":
      return physiologicalFlags(instance.status, state);
    case "tech":
      return technicalFlags(instance.status, alarmClass, state);
    case "special":
      return specialFlags(id, facts);
  }
}

function entryOf(
  id: AlarmId,
  instance: AlarmInstance,
  input: PresentationInput,
  pacerLead: boolean,
): PresentedAlarm {
  const spec = specOfAlarm(id);
  const alarmClass = classOfAlarm(id, pacerLead);
  const flags = flagsOf(id, instance, alarmClass, input.slice.name, input.facts);
  const { runtime, settings } = input;
  const ack = runtime.ackSources.find((candidate) => candidate.id === id);
  const triggered = runtime.triggered.find((candidate) => candidate.id === id);
  const activeSinceMs = instance.activeSinceMs ?? instance.conditionSinceMs;
  return {
    id,
    messageKey: textKeyOf(id, input.facts),
    kind: spec.kind,
    priority: levelOf(instance.priority),
    alarmClass,
    status: instance.status,
    ackSource: instance.status === "acknowledged" ? ack?.source : undefined,
    activeSinceMs,
    lastTriggeredMs: triggered?.atMs ?? activeSinceMs,
    row: spec.row,
    presented: flags.presented,
    audible: flags.audible,
    inPhysArea: false,
    prompt: flags.prompt,
    ackMark: instance.status === "acknowledged",
    exclusive: spec.exclusive,
    volume: spec.kind === "special" ? ALARM_S_VOLUME : settings.volume,
  };
}

/** The exclusive rule (D3-ALM-066, D3-ALM-067): while an exclusive alarm is presented the other high physiological alarms leave the area. */
function withAreas(entries: readonly PresentedAlarm[]): readonly PresentedAlarm[] {
  const exclusive = entries.some((entry) => entry.exclusive && entry.presented);
  return entries.map((entry) => ({
    ...entry,
    inPhysArea:
      entry.kind === "phys" &&
      entry.presented &&
      !(exclusive && !entry.exclusive && entry.priority === "high"),
  }));
}

/** The presentation of a device whose alarms are not running: nothing presented or audible. */
export const NO_PRESENTATION: AlarmPresentation = {
  state: "normal",
  pause: { running: false, remainingMs: 0 },
  resetOffered: false,
  resetPending: false,
  volume: 0,
  ecgLeadOffLevel: "low",
  spo2SensorOffLevel: "low",
  alarms: [],
  highestPresented: undefined,
  highestAudible: undefined,
};

function pauseOf(slice: AlarmStateSlice, nowMs: number): PauseView {
  return slice.pause.status === "running"
    ? { running: true, remainingMs: remainingMs(slice.pause, nowMs) }
    : { running: false, remainingMs: 0 };
}

function highestOf(
  entries: readonly PresentedAlarm[],
  predicate: (entry: PresentedAlarm) => boolean,
): AlarmLevel | undefined {
  const highest = highestPriority(entries, predicate);
  return highest === undefined ? undefined : levelOf(highest);
}

/**
 * The presentation of the alarms: the alarm state, the pause, the availability of `Alarm Reset`,
 * the pending reset symbol, the session volume and lead-off levels, and every alarm ranked with its
 * flags. A pure function of the state, the settings, the facts and the clock.
 *
 * @param input - The alarms, the state, the settings, the facts and the clock.
 * @returns The presentation; nothing presented before the lamp test ends (D3-ALM-009).
 */
export function presentationOf(input: PresentationInput): AlarmPresentation {
  const { runtime, slice, settings, facts, nowMs } = input;
  if (!runtime.running) {
    return NO_PRESENTATION;
  }
  const pacerLead = pacerFactHolds(facts, "pacerEcgLeadOff");
  const started = runtime.set.instances.flatMap((instance) =>
    instance.status !== "pending" && isAlarmId(instance.id)
      ? [entryOf(instance.id, instance, input, pacerLead)]
      : [],
  );
  const alarms = rankAlarms(withAreas(started));
  return {
    state: slice.name,
    pause: pauseOf(slice, nowMs),
    resetOffered: isAlarmResetOffered(slice, facts.mode),
    resetPending:
      runtime.resetPending &&
      alarms.some((entry) => entry.presented && entry.ackSource === "reset"),
    volume: settings.volume,
    ecgLeadOffLevel: settings.ecgLeadOffLevel,
    spo2SensorOffLevel: settings.spo2SensorOffLevel,
    alarms,
    highestPresented: highestOf(alarms, (entry) => entry.presented),
    highestAudible: highestOf(alarms, (entry) => entry.audible),
  };
}
