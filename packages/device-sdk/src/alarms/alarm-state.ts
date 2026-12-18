import type { AlarmPriority } from "./alarm-priority.js";

/**
 * Where one alarm instance is. An alarm without an instance is inactive.
 *
 * - `pending`: the condition holds but has not held for the onset delay yet.
 * - `active`: the condition holds (or held, for a latching alarm that has not ended) and the alarm is signalled.
 * - `acknowledged`: an audio pause silenced the alarm while its condition still holds.
 * - `latched`: the condition ended, but the alarm is still signalled until it is cleared.
 * - `deactivated`: the alarm was removed until its condition has been false once.
 */
export type AlarmStatus = "pending" | "active" | "acknowledged" | "latched" | "deactivated";

/** One alarm that is not inactive. */
export interface AlarmInstance {
  /** The id of the alarm definition; there is at most one instance per id. */
  readonly id: string;
  readonly status: AlarmStatus;
  /** The priority of the input of the latest evaluation. */
  readonly priority: AlarmPriority;
  /** The clock time at which the condition was first seen true for this instance. */
  readonly conditionSinceMs: number;
  /** The clock time at which the instance became active; `undefined` while it is `pending`. */
  readonly activeSinceMs: number | undefined;
}

/** All alarm instances of a device; an alarm that is inactive has none. */
export interface AlarmSetState {
  readonly instances: readonly AlarmInstance[];
}

/** The state without an alarm. */
export const EMPTY_ALARM_STATE: AlarmSetState = { instances: [] };

/**
 * The instance of an alarm.
 *
 * @param state - The alarm state.
 * @param id - The id of the alarm.
 * @returns The instance, or `undefined` while the alarm is inactive.
 */
export function instanceOf(state: AlarmSetState, id: string): AlarmInstance | undefined {
  return state.instances.find((instance) => instance.id === id);
}
