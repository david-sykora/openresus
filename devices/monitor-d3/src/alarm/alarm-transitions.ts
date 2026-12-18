import { acknowledge, clearLatched, deactivate, restore } from "@openresus/device-sdk/alarms";
import type { AlarmInstance, AlarmSetState } from "@openresus/device-sdk/alarms";

import { isAlarmId, specOfAlarm } from "./alarm-catalogue.js";

import type { AlarmClass, AlarmId } from "./alarm-catalogue.js";
import type { AckEntry, AckSource, AlarmRuntime } from "./alarm-runtime.js";
import type { AlarmStateName, AlarmStateTrigger } from "./alarm-state.js";

/**
 * The clearing class of an alarm at this moment (D3-ALM-145): the catalogue class, except that
 * the lead-off alarm is class C while the pacer form of D3-ALM-089 holds.
 *
 * @param id - The alarm.
 * @param pacerLeadOff - The pacer `ECG Lead Off` holds.
 * @returns A, B or C for a technical alarm; `undefined` for the others.
 */
export function classOfAlarm(id: AlarmId, pacerLeadOff: boolean): AlarmClass | undefined {
  return id === "ecgLeadOff" && pacerLeadOff ? "C" : specOfAlarm(id).alarmClass;
}

function techIdsWhere(
  set: AlarmSetState,
  pacerLeadOff: boolean,
  classes: readonly AlarmClass[],
): readonly string[] {
  return set.instances
    .filter((instance) => {
      if (instance.status !== "active" || !isAlarmId(instance.id)) {
        return false;
      }
      const alarmClass = classOfAlarm(instance.id, pacerLeadOff);
      return (
        specOfAlarm(instance.id).kind === "tech" &&
        alarmClass !== undefined &&
        classes.includes(alarmClass)
      );
    })
    .map((instance) => instance.id);
}

function withAcks(
  runtime: AlarmRuntime,
  ids: readonly string[],
  source: AckSource,
): readonly AckEntry[] {
  const others = runtime.ackSources.filter((entry) => !ids.includes(entry.id));
  return [...others, ...ids.map((id): AckEntry => ({ id, source }))];
}

/**
 * Applies the clearing class to every presented technical alarm (D3-ALM-145): A and B are
 * deactivated (a class B message stays as a prompt), C is acknowledged with the source; S alarms are
 * untouched (D3-ALM-078).
 *
 * @param runtime - The alarms before.
 * @param source - `reset` for the `Alarm Reset` key, `state` for a pause, `off` or `aed`.
 * @param pacerLeadOff - The pacer `ECG Lead Off` holds (it makes the lead-off alarm class C).
 * @returns The alarms after.
 */
export function clearByClass(
  runtime: AlarmRuntime,
  source: AckSource,
  pacerLeadOff: boolean,
): AlarmRuntime {
  const deactivated = techIdsWhere(runtime.set, pacerLeadOff, ["A", "B"]);
  const acknowledged = techIdsWhere(runtime.set, pacerLeadOff, ["C"]);
  if (deactivated.length === 0 && acknowledged.length === 0) {
    return runtime;
  }
  const set = acknowledge(deactivate(runtime.set, deactivated), acknowledged);
  return { ...runtime, set, ackSources: withAcks(runtime, acknowledged, source) };
}

/**
 * Restores the alarms acknowledged by a change of the state when the state returns to `normal`
 * (D3-ALM-147): those acknowledged by `Alarm Reset` stay acknowledged until their condition ends.
 *
 * @param runtime - The alarms before.
 * @returns The alarms after.
 */
export function restoreByState(runtime: AlarmRuntime): AlarmRuntime {
  const reset = runtime.ackSources.filter((entry) => entry.source === "reset");
  const set = acknowledge(
    restore(runtime.set),
    reset.map((entry) => entry.id),
  );
  return { ...runtime, set, ackSources: reset };
}

/**
 * Removes every latched alarm (D3-ALM-162, D3-ALM-172).
 *
 * @param runtime - The alarms before.
 * @returns The alarms after.
 */
export function removeLatched(runtime: AlarmRuntime): AlarmRuntime {
  return runtime.set.instances.some((instance) => instance.status === "latched")
    ? { ...runtime, set: clearLatched(runtime.set) }
    : runtime;
}

function changed(before: readonly AlarmInstance[], after: readonly AlarmInstance[]): boolean {
  return (
    before.length !== after.length ||
    before.some((instance, index) => instance.status !== after.at(index)?.status)
  );
}

/**
 * The `Alarm Reset` key (D3-ALM-161 to D3-ALM-165, AL07 to AL10, AL14): every presented active
 * physiological alarm is acknowledged, the classes apply to the technical alarms, latched alarms are
 * removed. A press that changes nothing leaves the alarms as they are, the pending symbol too.
 *
 * @param runtime - The alarms before.
 * @param pacerLeadOff - The pacer `ECG Lead Off` holds.
 * @returns The alarms after.
 */
export function pressReset(runtime: AlarmRuntime, pacerLeadOff: boolean): AlarmRuntime {
  const physiological = runtime.set.instances
    .filter(
      (instance) =>
        instance.status === "active" &&
        isAlarmId(instance.id) &&
        specOfAlarm(instance.id).kind === "phys",
    )
    .map((instance) => instance.id);
  const acknowledgedPhys: AlarmRuntime = {
    ...runtime,
    set: acknowledge(runtime.set, physiological),
    ackSources: withAcks(runtime, physiological, "reset"),
  };
  const after = removeLatched(clearByClass(acknowledgedPhys, "reset", pacerLeadOff));
  return changed(runtime.set.instances, after.set.instances)
    ? { ...after, resetPending: true }
    : runtime;
}

/** Whether a trigger clears the technical alarms by class: a pause, `off` or `aed` begins (AP04, AP06, AP08, AP09). */
function clears(from: AlarmStateName, to: AlarmStateName, trigger: AlarmStateTrigger): boolean {
  return (
    trigger !== "lampTest.end" &&
    trigger !== "power.off" &&
    from !== to &&
    from !== "aed" &&
    (to === "paused" || to === "off" || to === "aed")
  );
}

/**
 * The effects on the alarms of a change of the alarm state (the actions of the `AP` table):
 * `state.clear` and the removal of latched alarms when a pause, `off` or `aed` begins, the removal of
 * latched alarms by every Alarm Pause press, `state.restore` when `normal` returns from a pause,
 * `off` or `aed` (AP04 to AP12, D3-ALM-145, D3-ALM-147, D3-ALM-172).
 *
 * @param runtime - The alarms before.
 * @param from - The state before.
 * @param to - The state after.
 * @param trigger - The event.
 * @param pacerLeadOff - The pacer `ECG Lead Off` holds.
 * @returns The alarms after.
 */
export function applyStateEffects(
  runtime: AlarmRuntime,
  from: AlarmStateName,
  to: AlarmStateName,
  trigger: AlarmStateTrigger,
  pacerLeadOff: boolean,
): AlarmRuntime {
  if (from === to) {
    return runtime;
  }
  const begins = clears(from, to, trigger);
  const cleared = begins ? clearByClass(runtime, "state", pacerLeadOff) : runtime;
  const unlatched = begins || trigger === "press.pause" ? removeLatched(cleared) : cleared;
  const returns = to === "normal" && (from === "paused" || from === "off" || from === "aed");
  return returns ? restoreByState(unlatched) : unlatched;
}
