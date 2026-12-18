import type { AlarmInstance, AlarmSetState, AlarmStatus } from "./alarm-state.js";

function mapped(
  state: AlarmSetState,
  change: (instance: AlarmInstance) => AlarmInstance | undefined,
): AlarmSetState {
  return {
    instances: state.instances.flatMap((instance) => {
      const changed = change(instance);
      return changed === undefined ? [] : [changed];
    }),
  };
}

function withStatus(instance: AlarmInstance, status: AlarmStatus): AlarmInstance {
  return { ...instance, status };
}

/**
 * Acknowledges alarms: an `active` alarm of the list becomes `acknowledged`.
 *
 * @param state - The alarm state.
 * @param ids - The ids of the alarms to acknowledge.
 * @returns The new state.
 */
export function acknowledge(state: AlarmSetState, ids: readonly string[]): AlarmSetState {
  return mapped(state, (instance) =>
    instance.status === "active" && ids.includes(instance.id)
      ? withStatus(instance, "acknowledged")
      : instance,
  );
}

/**
 * Restores acknowledged alarms: every `acknowledged` alarm is `active` again; the next
 * evaluation ends the ones whose condition no longer holds.
 *
 * @param state - The alarm state.
 * @returns The new state.
 */
export function restore(state: AlarmSetState): AlarmSetState {
  return mapped(state, (instance) =>
    instance.status === "acknowledged" ? withStatus(instance, "active") : instance,
  );
}

/**
 * Clears latched alarms: every `latched` alarm is removed.
 *
 * @param state - The alarm state.
 * @returns The new state.
 */
export function clearLatched(state: AlarmSetState): AlarmSetState {
  return mapped(state, (instance) => (instance.status === "latched" ? undefined : instance));
}

/**
 * Deactivates alarms: an `active` or `acknowledged` alarm of the list is removed until its
 * condition has been false once; a recurrence afterwards is a new alarm.
 *
 * @param state - The alarm state.
 * @param ids - The ids of the alarms to deactivate.
 * @returns The new state.
 */
export function deactivate(state: AlarmSetState, ids: readonly string[]): AlarmSetState {
  return mapped(state, (instance) =>
    (instance.status === "active" || instance.status === "acknowledged") &&
    ids.includes(instance.id)
      ? withStatus(instance, "deactivated")
      : instance,
  );
}
