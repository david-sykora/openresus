import { ALLOWED_DEVICE_ACTIONS, SCENARIO_DEVICE_ACTIONS } from "@openresus/protocol";
import type { DeviceActionType, DeviceId, LockedDevice } from "@openresus/protocol";

import type { AutoMatcher, ScenarioDefinition } from "./schema.js";

/**
 * The device action a matcher waits for (NT-10): the capture of pacing is the action
 * `pacingChanged` (the server derives the entry `pacingCaptureChanged` from it), every other matcher
 * is the device action of the same name.
 *
 * @param matcher - The matcher of a task or a transition.
 * @returns The action type the monitor has to send for the matcher to hold.
 */
export function matcherAction(matcher: AutoMatcher): DeviceActionType {
  switch (matcher.type) {
    case "defibrillate":
      return "defibrillate";
    case "syncChanged":
      return "syncChanged";
    case "pacingCaptured":
      return "pacingChanged";
    case "twelveLeadAcquired":
      return "twelveLeadAcquired";
    case "analysisStarted":
      return "analysisStarted";
    default: {
      const unexpected: never = matcher;
      return unexpected;
    }
  }
}

function matchersOf(definition: ScenarioDefinition): readonly AutoMatcher[] {
  const matchers: AutoMatcher[] = [];
  for (const phase of definition.phases) {
    for (const task of phase.tasks) {
      if (task.auto !== undefined) {
        matchers.push(task.auto);
      }
    }
    for (const transition of phase.transitions) {
      if (transition.source === "monitor") {
        matchers.push(transition.condition);
      }
    }
  }
  for (const group of definition.extraTasks) {
    for (const task of group.tasks) {
      if (task.auto !== undefined) {
        matchers.push(task.auto);
      }
    }
  }
  return matchers;
}

/**
 * The device actions a scenario needs the monitor to send, derived from its matchers and never
 * written by hand (ADR 0023 decision 4, NT-10): every `auto` of a task of a phase, of an extra
 * task and of a `source: monitor` transition.
 *
 * @param definition - A validated scenario.
 * @returns The distinct action types, sorted.
 */
export function requiredDeviceActions(definition: ScenarioDefinition): DeviceActionType[] {
  const actions = new Set<DeviceActionType>(matchersOf(definition).map(matcherAction));
  return [...actions].sort();
}

/**
 * The actions a scenario needs that no model of a set can send (NT-10, MP-04): a model of the set
 * that can send an action covers it. An empty set restricts nothing.
 *
 * @param definition - A validated scenario.
 * @param deviceIds - The monitor models that may run it (the connected ones).
 * @returns The required action types missing from `ALLOWED_DEVICE_ACTIONS` of every model of the
 *   set, sorted; empty when the set is empty or one of its models can run the scenario.
 */
export function unsupportedActions(
  definition: ScenarioDefinition,
  deviceIds: readonly DeviceId[],
): DeviceActionType[] {
  if (deviceIds.length === 0) {
    return [];
  }
  return requiredDeviceActions(definition).filter((action) =>
    deviceIds.every((deviceId) => {
      const { [deviceId]: allowed } = ALLOWED_DEVICE_ACTIONS;
      return !allowed.includes(action);
    }),
  );
}

/**
 * The models among `deviceIds` that cannot run a scenario, each with what it lacks (MP-06, MP-07):
 * the device actions the scenario waits for that the model may not send, in the order shock, sync,
 * pacing, analysis, 12-lead. One function decides the join refusal of the server and the locked rows
 * of the picker.
 *
 * @param definition - A validated scenario.
 * @param deviceIds - The models to check, in the order the result keeps.
 * @returns The locked models; empty when each of them can run the scenario.
 */
export function lockedDevicesOf(
  definition: ScenarioDefinition,
  deviceIds: readonly DeviceId[],
): LockedDevice[] {
  const locked: LockedDevice[] = [];
  for (const deviceId of deviceIds) {
    const lacking = new Set(unsupportedActions(definition, [deviceId]));
    const missingActions = SCENARIO_DEVICE_ACTIONS.filter((action) => lacking.has(action));
    if (missingActions.length > 0) {
      locked.push({ deviceId, missingActions });
    }
  }
  return locked;
}
