import { EMPTY_ALARM_STATE, remainingMs } from "@openresus/device-sdk/alarms";
import type { AlarmInstance, AlarmSetState } from "@openresus/device-sdk/alarms";

import { evaluateAlarmSet, onsetDeadline } from "./alarm-evaluate.js";
import { arePhysiologicalAlarmsPresented } from "./alarm-state.js";

import type { AlarmFacts } from "./alarm-facts.js";
import type { AlarmSettings } from "./alarm-settings.js";
import type { AlarmStateSlice } from "./alarm-state.js";

/** The source of the acknowledgement of an alarm: the `Alarm Reset` key or a change of the alarm state. */
export type AckSource = "reset" | "state";

/** The source of one acknowledged alarm. */
export interface AckEntry {
  readonly id: string;
  readonly source: AckSource;
}

/** The time an alarm was last triggered: it starts or starts again (D3-ALM-096). */
export interface TriggerEntry {
  readonly id: string;
  readonly atMs: number;
}

/**
 * What the machine remembers of the alarms besides the state: the SDK instances, the source of each
 * acknowledgement, whether the reset symbol is pending, the time each alarm was last triggered and the
 * time of the one delayed wake-up. Fresh at every new mission and at every switch-off (D3-ALM-010,
 * D3-ALM-211, AL17).
 */
export interface AlarmRuntime {
  /** The lamp test is over: alarms are evaluated (D3-ALM-009). */
  readonly running: boolean;
  readonly set: AlarmSetState;
  readonly ackSources: readonly AckEntry[];
  /** `Alarm Reset` was pressed and no alarm has become active since (D3-ALM-163, D3-ALM-101). */
  readonly resetPending: boolean;
  readonly triggered: readonly TriggerEntry[];
  /** The time of the delayed `alarm.wake` event that is set; `undefined` for none. */
  readonly wakeAt: number | undefined;
}

/** No alarm, no pause, no acknowledgement; the lamp test is not over. */
export const FRESH_ALARMS: AlarmRuntime = {
  running: false,
  set: EMPTY_ALARM_STATE,
  ackSources: [],
  resetPending: false,
  triggered: [],
  wakeAt: undefined,
};

/** What settling the alarms reads. */
export interface SettleInput {
  readonly facts: AlarmFacts;
  readonly settings: AlarmSettings;
  readonly slice: AlarmStateSlice;
  readonly nowMs: number;
}

function isLive(instance: AlarmInstance | undefined): boolean {
  return instance?.status === "active" || instance?.status === "acknowledged";
}

/** The ids that became active in this step: they started, or started again from latched (D3-ALM-163, D3-ALM-171). */
function becameActive(before: AlarmSetState, after: AlarmSetState): readonly string[] {
  return after.instances
    .filter(
      (instance) =>
        instance.status === "active" &&
        !isLive(before.instances.find((candidate) => candidate.id === instance.id)),
    )
    .map((instance) => instance.id);
}

/** The time of the pause end, or `undefined` without a running pause or at or after the end (decision: a due time is handled once). */
export function pauseEndOf(slice: AlarmStateSlice, nowMs: number): number | undefined {
  const { pause } = slice;
  return pause.status === "running" && remainingMs(pause, nowMs) > 0
    ? pause.startedAtMs + pause.durationMs
    : undefined;
}

function earliest(times: readonly (number | undefined)[]): number | undefined {
  const due = times.filter((time): time is number => time !== undefined);
  return due.length === 0 ? undefined : Math.min(...due);
}

function keptAcknowledged(entries: readonly AckEntry[], set: AlarmSetState): readonly AckEntry[] {
  return entries.filter((entry) =>
    set.instances.some(
      (instance) => instance.id === entry.id && instance.status === "acknowledged",
    ),
  );
}

function triggersAfter(
  runtime: AlarmRuntime,
  after: AlarmSetState,
  started: readonly string[],
  nowMs: number,
): readonly TriggerEntry[] {
  const kept = runtime.triggered.filter(
    (entry) =>
      !started.includes(entry.id) && after.instances.some((instance) => instance.id === entry.id),
  );
  return [...kept, ...started.map((id): TriggerEntry => ({ id, atMs: nowMs }))];
}

/**
 * Evaluates the alarms at the time of the clock and works out the next wake-up (D3-ALM-007,
 * D3-ALM-009). The result is the same object when nothing changed, so a caller can tell a settled
 * state by identity. Alarms are not evaluated before the lamp test ends.
 *
 * @param runtime - The alarms before.
 * @param input - The facts, the settings in force, the alarm state and the clock.
 * @returns The alarms after.
 */
export function settleAlarms(runtime: AlarmRuntime, input: SettleInput): AlarmRuntime {
  if (!runtime.running) {
    return runtime;
  }
  const { nowMs } = input;
  const evaluation = evaluateAlarmSet(runtime.set, {
    facts: input.facts,
    settings: input.settings,
    latchesPhysiological: arePhysiologicalAlarmsPresented(input.slice),
    nowMs,
  });
  const started = becameActive(runtime.set, evaluation.set);
  const next: AlarmRuntime = {
    running: true,
    set: evaluation.set,
    ackSources: keptAcknowledged(runtime.ackSources, evaluation.set),
    resetPending: runtime.resetPending && started.length === 0,
    triggered: triggersAfter(runtime, evaluation.set, started, nowMs),
    wakeAt: earliest([onsetDeadline(evaluation, nowMs), pauseEndOf(input.slice, nowMs)]),
  };
  return sameRuntime(runtime, next) ? runtime : next;
}

function sameInstance(left: AlarmInstance, right: AlarmInstance): boolean {
  return (
    left.id === right.id &&
    left.status === right.status &&
    left.priority === right.priority &&
    left.conditionSinceMs === right.conditionSinceMs &&
    left.activeSinceMs === right.activeSinceMs
  );
}

/** An entry of the runtime that belongs to an alarm. */
interface IdEntry {
  readonly id: string;
}

function sameEntries<TEntry extends IdEntry>(
  left: readonly TEntry[],
  right: readonly TEntry[],
  same: (a: TEntry, b: TEntry) => boolean,
): boolean {
  return (
    left.length === right.length &&
    left.every((entry, index) => {
      const other = right.at(index);
      return other !== undefined && same(entry, other);
    })
  );
}

/**
 * Whether two states of the alarms are the same for the machine: the guard of the settling compares
 * them, so the evaluation after every event stops once nothing changes.
 *
 * @param left - One state.
 * @param right - The other.
 * @returns `true` when every field is equal.
 */
export function sameRuntime(left: AlarmRuntime, right: AlarmRuntime): boolean {
  return (
    left.running === right.running &&
    left.resetPending === right.resetPending &&
    left.wakeAt === right.wakeAt &&
    sameEntries(left.set.instances, right.set.instances, sameInstance) &&
    sameEntries(left.ackSources, right.ackSources, (a, b) => a.source === b.source) &&
    sameEntries(left.triggered, right.triggered, (a, b) => a.atMs === b.atMs)
  );
}
