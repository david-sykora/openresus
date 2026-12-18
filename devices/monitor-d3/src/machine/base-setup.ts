import { setup } from "xstate";

import { alarmStateActions } from "./actions/alarm-state-actions.js";
import { machineTypes } from "./machine-types.js";

/**
 * The typed XState setup the action modules build their actions from. It knows the action
 * `applyAlarmTrigger` by name, so that any `enqueueActions` action can raise it in order. The
 * machine itself is made from `machineSetup` in `machine-setup.ts`, which adds all the actions,
 * guards and delays.
 */
export const base = setup({ types: machineTypes(), actions: alarmStateActions });
